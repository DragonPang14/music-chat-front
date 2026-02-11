import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";

import ElementPlus from "element-plus";
import "element-plus/dist/index.css";

// 创建Vue应用并全局使用Element Plus
const app = createApp(App);
app.use(ElementPlus);
app.mount("#app");
