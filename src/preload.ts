import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('profiles', {
  state: () => ipcRenderer.invoke('state'),
  chooseApp: () => ipcRenderer.invoke('choose-app'),
  chooseData: () => ipcRenderer.invoke('choose-data'),
  add: (value: unknown) => ipcRenderer.invoke('add', value),
  switch: (id: string, target: number) => ipcRenderer.invoke('switch', id, target),
  rename: (id: string, names: string[]) => ipcRenderer.invoke('rename', id, names),
  openActive: (id: string) => ipcRenderer.invoke('open-active', id),
  backups: () => ipcRenderer.invoke('backups')
});
