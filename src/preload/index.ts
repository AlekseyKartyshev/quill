import { contextBridge, ipcRenderer } from 'electron';
import type { AppCommand, QuillAPI } from '../shared/types';

const api: QuillAPI = {
  saveBook: (root, details) => ipcRenderer.invoke('quill:book-save', root, details),
  renameBook: (root, name) => ipcRenderer.invoke('quill:book-rename', root, name),
  bookCover: (root, action) => ipcRenderer.invoke('quill:book-cover', root, action),
  menuAction: action => ipcRenderer.invoke('quill:menu-action', action),
  rendererReady: () => ipcRenderer.send('quill:renderer-ready'),
  bootstrap: () => ipcRenderer.invoke('quill:bootstrap'),
  openProject: create => ipcRenderer.invoke('quill:project-open', create),
  closeProject: () => ipcRenderer.invoke('quill:project-close'),
  tree: () => ipcRenderer.invoke('quill:tree'),
  read: path => ipcRenderer.invoke('quill:read', path),
  readImage: (root, documentPath, source) => ipcRenderer.invoke('quill:read-image', root, documentPath, source),
  importImage: (root, bytes) => ipcRenderer.invoke('quill:import-image', root, bytes),
  write: (path, content, revision) => ipcRenderer.invoke('quill:write', path, content, revision),
  create: (parent, name, kind) => ipcRenderer.invoke('quill:create', parent, name, kind),
  createNew: (parent, kind, template) => ipcRenderer.invoke('quill:create-new', parent, kind, template),
  readTemplate: id => ipcRenderer.invoke('quill:template-read', id),
  writeTemplate: (id, content, revision) => ipcRenderer.invoke('quill:template-write', id, content, revision),
  move: (from, to) => ipcRenderer.invoke('quill:move', from, to),
  trash: path => ipcRenderer.invoke('quill:trash', path),
  preferences: patch => ipcRenderer.invoke('quill:preferences', patch),
  confirmUnsaved: () => ipcRenderer.invoke('quill:confirm-unsaved'),
  setDirty: dirty => ipcRenderer.send('quill:dirty', dirty),
  closeWindow: () => ipcRenderer.send('quill:close-window'),
  onCommand: callback => {
    const listener = (_event: Electron.IpcRendererEvent, command: AppCommand) => callback(command);
    ipcRenderer.on('quill:command', listener);
    return () => ipcRenderer.removeListener('quill:command', listener);
  },
};
contextBridge.exposeInMainWorld('quill', api);
