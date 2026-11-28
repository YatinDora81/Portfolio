export default function NoteLoading() {
  return (
    <div className="nt-blank" aria-busy="true" aria-label="Loading note">
      <div className="nt-blank-h" style={{ opacity: 0.35 }}>
        Loading…
      </div>
      <p className="nt-blank-p" style={{ opacity: 0.3 }}>
        Opening this note.
      </p>
    </div>
  );
}
