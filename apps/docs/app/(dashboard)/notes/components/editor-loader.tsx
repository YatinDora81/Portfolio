"use client";

import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import AnswerEditor, { type AnswerEditorProps } from "./answer-editor";

interface EditorLoaderProps extends AnswerEditorProps {
  children: ReactNode;
}

function Gate({ children, ...props }: EditorLoaderProps) {
  return useSearchParams().get("edit") === "1" ? (
    <AnswerEditor key={props.nodeId} {...props} />
  ) : (
    <>{children}</>
  );
}

/**
 * Static import — dynamic() left Firefox/Edge stuck on “Opening the editor…”
 * after a hard reload under parallel e2e load.
 */
export function EditorLoader({ children, ...props }: EditorLoaderProps) {
  return (
    <Suspense fallback={children}>
      <Gate {...props}>{children}</Gate>
    </Suspense>
  );
}
