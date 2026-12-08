import { contextBridge, ipcRenderer } from 'electron';

export interface ShellTabPayload {
  activeTabId: string | null;
  tabs: Array<{ id: string; title: string }>;
}

contextBridge.exposeInMainWorld('craftPadDesktopTabs', {
  platform: process.platform,
  getTabs: (): Promise<ShellTabPayload> => ipcRenderer.invoke('shell:get-tabs'),
  newTab: (): Promise<string> => ipcRenderer.invoke('shell:new-tab'),
  activateTab: (id: string): Promise<void> => ipcRenderer.invoke('shell:activate-tab', id),
  closeTab: (id: string): Promise<void> => ipcRenderer.invoke('shell:close-tab', id),
  onTabsUpdated: (cb: (payload: ShellTabPayload) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, payload: ShellTabPayload) => cb(payload);
    ipcRenderer.on('shell:tabs-updated', listener);
    return () => ipcRenderer.removeListener('shell:tabs-updated', listener);
  },
});
