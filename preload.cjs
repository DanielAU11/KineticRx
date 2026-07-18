const { contextBridge, ipcRenderer } = require("electron");
const { readSheet } = require("read-excel-file/node");
const { jStat } = require("jstat");

contextBridge.exposeInMainWorld("kineticRx", {
  isElectron: true,
  parseWorkbook: async (arrayBuffer) => {
    return readSheet(Buffer.from(arrayBuffer));
  },
  studentTInv: (probability, degreesOfFreedom) => jStat.studentt.inv(probability, degreesOfFreedom),
  studentTCdf: (value, degreesOfFreedom) => jStat.studentt.cdf(value, degreesOfFreedom),
  onMenuAction: (callback) => {
    const channels = ["menu:load-demo", "menu:run-analysis", "menu:about"];
    channels.forEach((channel) => {
      ipcRenderer.on(channel, () => callback(channel));
    });
  },
});
