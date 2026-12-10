import { URL_TABLEUR_SCORES } from "../online/config";
import "../ui/style.css";
import "./prof.css";
import { htmlProf } from "./page";

const app = document.querySelector("#app");
if (!app) throw new Error("Point de montage introuvable");
app.innerHTML = htmlProf(URL_TABLEUR_SCORES, import.meta.env.BASE_URL);
