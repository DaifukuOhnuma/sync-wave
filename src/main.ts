import { project } from "./content/project";
import { compile } from "./content/schema";
document.querySelector("#app")!.textContent = "Sync-wave · " + compile(project()).name;
