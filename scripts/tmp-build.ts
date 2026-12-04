import { writeFileSync } from "node:fs";
import { buildReport, buildSite } from "../src/report/build.js";
import { demoOptions, loadReportData } from "../src/report/data.js";
const d = loadReportData(demoOptions());
writeFileSync("site/index.html", buildSite(d)); writeFileSync("report/index.html", buildReport(d));
