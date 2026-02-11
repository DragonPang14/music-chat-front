<template>
    <!-- 页面整体容器 -->
    <div class="container" style="width: 1000px; margin: 20px auto">
        <!-- 1. 音乐搜索区域 -->
        <div class="search-box" style="margin-bottom: 20px">
            <el-input v-model="searchKeyword" placeholder="输入歌曲名/歌手名搜索" style="width: 400px" @keyup.enter="searchMusic" />
            <el-button type="primary" @click="searchMusic" style="margin-left: 10px">搜索</el-button>

            <!-- 搜索结果列表 -->
            <el-list border style="margin-top: 10px; max-height: 200px; overflow-y: auto">
                <el-list-item v-for="song in musicList" :key="song.id">
                    <div style="display: flex; justify-content: space-between; align-items: center; width: 100%">
                        <span>{{ song.name }} - {{ song.artist }}</span>
                        <div>
                            <el-button size="small" @click="playSong(song)">播放</el-button>
                            <el-button size="small" type="success" @click="shareSong(song)">分享</el-button>
                        </div>
                    </div>
                </el-list-item>
            </el-list>
        </div>

        <!-- 2. 音乐播放区域 -->
        <div class="player-box" style="margin-bottom: 20px; padding: 10px; border: 1px solid #eee; border-radius: 4px">
            <div v-if="currentSong">
                <h4>当前播放：{{ currentSong.name }} - {{ currentSong.artist }}</h4>
                <el-slider v-model="playTime" :max="songDuration" @change="updatePlayTime" style="width: 400px" />
                <el-button @click="togglePlay">{{ isPlaying ? "暂停" : "播放" }}</el-button>
            </div>
            <div v-else>请选择歌曲播放</div>
        </div>

        <!-- 3. 聊天室区域 -->
        <div class="chat-box" style="display: flex">
            <!-- 聊天记录 -->
            <div style="width: 600px; height: 400px; border: 1px solid #eee; border-radius: 4px; padding: 10px; overflow-y: auto" ref="chatContent">
                <!-- 普通聊天消息 -->
                <div v-for="(msg, index) in chatMessages" :key="index" style="margin: 5px 0">
                    <span style="color: #999; font-size: 12px">{{ msg.time }}</span>
                    <span style="font-weight: bold; margin: 0 5px">{{ msg.userId }}：</span>
                    <span>{{ msg.msg }}</span>
                </div>
                <!-- 歌曲分享消息 -->
                <div v-for="(share, index) in shareMessages" :key="index" style="margin: 5px 0; color: #409eff">
                    <span style="color: #999; font-size: 12px">{{ share.time }}</span>
                    <span style="font-weight: bold; margin: 0 5px">{{ share.userId }}</span>
                    <span>分享了：{{ share.song.name }} - {{ share.song.artist }}</span>
                    <span style="margin-left: 10px">理由：{{ share.reason }}</span>
                    <el-button size="mini" @click="playSong(share.song)">播放</el-button>
                </div>
            </div>

            <!-- 发送消息区域 -->
            <div style="margin-left: 20px; width: 300px">
                <el-input type="textarea" v-model="chatInput" placeholder="输入聊天内容" rows="5" @keyup.enter="sendChatMsg" />
                <el-button type="primary" @click="sendChatMsg" style="margin-top: 10px; width: 100%">发送消息</el-button>

                <!-- 分享理由弹窗 -->
                <el-dialog v-model="shareDialogVisible" title="分享歌曲">
                    <el-input type="textarea" v-model="shareReason" placeholder="输入分享理由" rows="3" />
                    <template #footer>
                        <el-button @click="shareDialogVisible = false">取消</el-button>
                        <el-button type="primary" @click="submitShare">确认分享</el-button>
                    </template>
                </el-dialog>
            </div>
        </div>
    </div>
</template>

<script setup>
// 导入需要的工具包
import { ref, onMounted } from "vue";
import axios from "axios";
import { Howl } from "howler";
import { io } from "socket.io-client";
import { ElMessage } from "element-plus";

// ===================== 基础配置 =====================
// 1. 连接聊天室后端（替换成你的后端地址，本地后端是http://localhost:3000）
const socket = io("http://localhost:3000");
// 2. 聊天室ID（固定一个测试用）
const roomId = "test-room-1";
// 3. 临时用户ID（随机生成，不用登录）
const userId = "用户" + Math.floor(Math.random() * 1000);

// ===================== 音乐相关状态 =====================
const searchKeyword = ref(""); // 搜索框内容
const musicList = ref([]); // 搜索结果列表
const currentSong = ref(null); // 当前播放的歌曲
const isPlaying = ref(false); // 是否正在播放
const playTime = ref(0); // 当前播放进度
const songDuration = ref(0); // 歌曲总时长
let sound = null; // 音乐播放实例（Howler）

// ===================== 聊天室相关状态 =====================
const chatInput = ref(""); // 聊天输入框
const chatMessages = ref([]); // 普通聊天消息
const shareMessages = ref([]); // 歌曲分享消息
const shareDialogVisible = ref(false); // 分享弹窗是否显示
const shareReason = ref(""); // 分享理由
const currentShareSong = ref(null); // 要分享的歌曲

// ===================== 初始化 =====================
onMounted(() => {
    // 1. 加入聊天室
    socket.emit("joinRoom", roomId);

    // 2. 监听聊天室消息
    // 接收普通聊天消息
    socket.on("receiveChatMsg", (msg) => {
        chatMessages.value.push(msg);
        // 自动滚动到最新消息
        scrollToBottom();
    });

    // 接收歌曲分享消息
    socket.on("newShare", (share) => {
        shareMessages.value.push(share);
        scrollToBottom();
    });

    // 同步播放状态（其他用户操作时同步）
    socket.on("syncPlayState", (state) => {
        if (!state.songUrl) return;
        // 如果是新歌曲，重新播放
        if (currentSong.value?.songUrl !== state.songUrl) {
            playSong({ songUrl: state.songUrl, name: "同步歌曲", artist: "未知" });
        } else {
            // 同步播放/暂停和进度
            isPlaying.value = state.isPlaying;
            playTime.value = state.currentTime;
            if (sound) {
                state.isPlaying ? sound.play() : sound.pause();
                sound.seek(state.currentTime);
            }
        }
    });
});

// ===================== 音乐功能 =====================
// 1. 搜索音乐（调用LX Music API，本地地址是http://localhost:9763）
const searchMusic = async () => {
    if (!searchKeyword.value) {
        ElMessage.warning("请输入搜索关键词");
        return;
    }
    try {
        // 请求LX Music API搜索歌曲
        const res = await axios.get("http://localhost:9763/api/search", {
            params: { keyword: searchKeyword.value, source: "all" },
        });
        // 格式化结果（只取需要的字段）
        musicList.value = res.data.result.map((item) => ({
            id: item.id,
            name: item.name,
            artist: item.artist,
            platform: item.source,
            songId: item.songid || item.id,
        }));
    } catch (err) {
        ElMessage.error("搜索失败：" + err.message);
    }
};

// 2. 播放歌曲
const playSong = async (song) => {
    try {
        // 如果是同步播放（已有songUrl），直接用；否则请求播放地址
        let songUrl = song.songUrl;
        if (!songUrl) {
            const res = await axios.get("http://localhost:9763/api/url", {
                params: { songmid: song.songId, source: song.platform, br: "320k" },
            });
            songUrl = res.data.url;
        }

        // 销毁旧的播放实例
        if (sound) sound.unload();

        // 创建新的播放实例
        sound = new Howl({
            src: [songUrl],
            html5: true, // 强制用HTML5播放，避免跨域问题
        });

        // 加载完成后播放
        sound.on("load", () => {
            songDuration.value = sound.duration();
            currentSong.value = { ...song, songUrl };
            sound.play();
            isPlaying.value = true;
            // 同步播放状态到聊天室
            socket.emit("controlPlay", {
                roomId,
                isPlaying: true,
                songUrl,
                currentTime: 0,
            });
        });

        // 实时更新播放进度
        sound.on("timeupdate", () => {
            if (sound.playing()) {
                playTime.value = sound.seek();
            }
        });

        // 播放结束
        sound.on("end", () => {
            isPlaying.value = false;
        });
    } catch (err) {
        ElMessage.error("播放失败：" + err.message);
    }
};

// 3. 播放/暂停切换
const togglePlay = () => {
    if (!sound) return;
    if (sound.playing()) {
        sound.pause();
        isPlaying.value = false;
        socket.emit("controlPlay", {
            roomId,
            isPlaying: false,
            songUrl: currentSong.value.songUrl,
            currentTime: sound.seek(),
        });
    } else {
        sound.play();
        isPlaying.value = true;
        socket.emit("controlPlay", {
            roomId,
            isPlaying: true,
            songUrl: currentSong.value.songUrl,
            currentTime: sound.seek(),
        });
    }
};

// 4. 调整播放进度
const updatePlayTime = (time) => {
    if (!sound) return;
    sound.seek(time);
    playTime.value = time;
    socket.emit("updatePlayTime", { roomId, currentTime: time });
};

// ===================== 聊天室功能 =====================
// 1. 打开分享弹窗
const shareSong = (song) => {
    currentShareSong.value = song;
    shareReason.value = "";
    shareDialogVisible.value = true;
};

// 2. 提交分享
const submitShare = async () => {
    if (!currentShareSong.value || !shareReason.value) {
        ElMessage.warning("请填写分享理由");
        return;
    }
    try {
        // 发送分享消息到聊天室
        socket.emit("newShare", {
            song: currentShareSong.value,
            reason: shareReason.value,
            userId,
            time: new Date().toLocaleTimeString(),
        });
        // 也可以调用后端接口存储分享记录（可选）
        // await axios.post('http://localhost:3000/api/music/share', { ... })
        ElMessage.success("分享成功");
        shareDialogVisible.value = false;
    } catch (err) {
        ElMessage.error("分享失败：" + err.message);
    }
};

// 3. 发送聊天消息
const sendChatMsg = () => {
    if (!chatInput.value) return;
    // 发送消息到聊天室
    socket.emit("sendChatMsg", {
        roomId,
        msg: chatInput.value,
        userId,
        time: new Date().toLocaleTimeString(),
    });
    // 清空输入框
    chatInput.value = "";
};

// 辅助：滚动到聊天底部
const scrollToBottom = () => {
    const chatDom = document.querySelector(".chat-box .el-scrollbar__wrap");
    if (chatDom) chatDom.scrollTop = chatDom.scrollHeight;
};
</script>

<style scoped>
/* 简单样式，不用改 */
.container {
    font-family: "Microsoft YaHei";
}
</style>
