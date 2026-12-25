import { Extension } from "@tiptap/core";
import type * as Y from "yjs";

// ProseMirror's Yjs fragment does not include document-root attributes.
// Keep supported layout metadata in a separate CRDT map.
export function collaborationMetadata(doc: Y.Doc) {
  const meta = doc.getMap<unknown>("meta");
  let ready = false, syncing = false, active = true;
  let unsubscribe: (() => void) | undefined;
  return Extension.create({
    name: "zipdropCollaborationMetadata",
    onCreate() {
      active = true; ready = false;
      const editor = this.editor;
      const apply = () => queueMicrotask(() => {
        if (!active || editor.isDestroyed) return;
        let transaction = editor.state.tr;
        for (const key of ["importMetadata", "layoutData"]) {
          const value = meta.get(key) || null;
          if (JSON.stringify(editor.state.doc.attrs[key] || null) !== JSON.stringify(value))
            transaction = transaction.setDocAttribute(key, value);
        }
        if (transaction.docChanged) {
          syncing = true;
          try { editor.view.dispatch(transaction.setMeta("addToHistory", false)); }
          finally { syncing = false; }
        }
        ready = true;
      });
      meta.observe(apply);
      unsubscribe = () => meta.unobserve(apply);
      apply();
    },
    onTransaction({ editor, transaction }) {
      if (!ready || syncing || !transaction.docChanged) return;
      for (const key of ["importMetadata", "layoutData"]) {
        if (transaction.before.attrs[key] === transaction.doc.attrs[key]) continue;
        const value = editor.state.doc.attrs[key] || null;
        if (JSON.stringify(meta.get(key) || null) !== JSON.stringify(value)) {
          if (value) meta.set(key, value);
          else meta.delete(key);
        }
      }
    },
    onDestroy() { active = false; ready = false; unsubscribe?.(); },
  });
}
