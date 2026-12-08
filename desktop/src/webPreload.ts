import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('craftPadShell', {
  platform: process.platform,
  openCraftpadFile: () => ipcRenderer.invoke('web:open-craftpad'),
  saveCraftpadFile: (filename: string, contents: string) =>
    ipcRenderer.invoke('web:save-craftpad', filename, contents),
});
