/**
 * Stable `data-testid` contracts for the notes vault UI.
 * Prefer these over CSS/classes so refactors do not break automation.
 */
export const notesTestIds = {
  tree: "notes-tree",
  openDrawer: "notes-open-drawer",
  row: "notes-row",
  rowMenu: "notes-row-menu",
  rowToggle: "notes-row-toggle",
  nameInput: "notes-name-input",
  newFolder: "notes-new-folder",
  newQuestion: "notes-new-question",
  newQuestionInFolder: "notes-new-note",
  newSubfolder: "notes-new-subfolder",
  renameAction: "notes-action-rename",
  moveAction: "notes-action-move",
  duplicateAction: "notes-action-duplicate",
  trashAction: "notes-action-trash",
  reloadVault: "notes-reload",
  openTrash: "notes-open-trash",
  trashView: "notes-trash-view",
  trashRow: "notes-trash-row",
  trashRestore: "notes-trash-restore",
  trashDeleteForever: "notes-trash-delete",
  trashEmptyAll: "notes-trash-empty",
  editAnswer: "notes-edit-answer",
  duplicateAnswer: "notes-duplicate-answer",
  answerEditor: "answer-editor",
  answerSaveStatus: "answer-save-status",
  answerConflictBanner: "answer-conflict",
} as const;
