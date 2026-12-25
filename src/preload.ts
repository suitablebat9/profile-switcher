import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('profiles', {
  onNewProfile: (callback: (id: string) => void) => { ipcRenderer.on('new-profile', (_event, id) => callback(id)); },
  addProfile: (id: string, name: string) => ipcRenderer.invoke('add-profile', id, name),
  onSetup: (callback: (value: unknown) => void) => { ipcRenderer.on('setup-app', (_event, value) => callback(value)); },
  onUpdated: (callback: (value: unknown) => void) => { ipcRenderer.on('profiles-updated', (_event, value) => callback(value)); },
  state: () => ipcRenderer.invoke('state'),
  chooseApp: () => ipcRenderer.invoke('choose-app'),
  chooseData: () => ipcRenderer.invoke('choose-data'),
  add: (value: unknown) => ipcRenderer.invoke('add', value),
  switch: (id: string, target: number) => ipcRenderer.invoke('switch', id, target),
  rename: (id: string, names: string[]) => ipcRenderer.invoke('rename', id, names),
  openActive: (id: string) => ipcRenderer.invoke('open-active', id),
  backups: () => ipcRenderer.invoke('backups')
});
