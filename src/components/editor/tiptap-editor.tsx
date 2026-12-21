"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { documentContentSchema } from "@/lib/validations/documents";
import type { DocumentContent } from "@/types";

type TiptapEditorProps = {
  content: DocumentContent;
  editable: boolean;
  onContentChange: (content: DocumentContent) => void;
  onContentError: (message: string) => void;
};

function ToolbarButton({
  label,
  active = false,
  toggleable = true,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  toggleable?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={toggleable ? active : undefined}
      disabled={disabled}
      onClick={onClick}
      className={`focus-visible:outline-ring flex size-8 shrink-0 items-center justify-center rounded text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export function TiptapEditor({ content, editable, onContentChange, onContentError }: TiptapEditorProps) {
  const onChangeRef = useRef(onContentChange);
  const onErrorRef = useRef(onContentError);
  useEffect(() => {
    onChangeRef.current = onContentChange;
  }, [onContentChange]);
  useEffect(() => {
    onErrorRef.current = onContentError;
  }, [onContentError]);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content,
    extensions: [
      StarterKit,
      Underline,
      Placeholder.configure({
        placeholder: "Start writing your document...",
      }),
    ],
    editorProps: {
      attributes: {
        class:
          "mx-auto min-h-[520px] w-full max-w-[1056px] flex-1 px-6 py-7 text-[16px] leading-7 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-12 sm:py-9 [&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-[30px] [&_h1]:leading-tight [&_h1]:font-semibold [&_h2]:mt-7 [&_h2]:mb-3 [&_h2]:text-[24px] [&_h2]:leading-tight [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-[20px] [&_h3]:leading-tight [&_h3]:font-semibold [&_p]:my-3 [&_p]:leading-7 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#c7cbd4] [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_hr]:my-6 [&_a]:text-primary",
        "aria-label": "Document content",
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const parsed = documentContentSchema.safeParse(currentEditor.getJSON());
      if (parsed.success) {
        onChangeRef.current(parsed.data);
      } else {
        onErrorRef.current("The editor produced content that could not be saved.");
      }
    },
  });

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  if (!editor) return <div className="min-h-[520px]" aria-label="Loading editor" />;

  const canEdit = editable;
  const toggle = (command: () => boolean) => () => {
    if (canEdit) command();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {canEdit && (
        <div className="bg-surface sticky top-0 z-10 border-b">
          <div
            role="toolbar"
            aria-label="Text formatting"
            className="mx-auto flex w-full max-w-[1056px] flex-wrap items-center gap-1 px-6 py-2 sm:px-12"
          >
            <ToolbarButton
              label="Paragraph"
              active={editor.isActive("paragraph")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().setParagraph().run())}
            >
              <Pilcrow className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Heading 1"
              active={editor.isActive("heading", { level: 1 })}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleHeading({ level: 1 }).run())}
            >
              <Heading1 className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Heading 2"
              active={editor.isActive("heading", { level: 2 })}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}
            >
              <Heading2 className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Heading 3"
              active={editor.isActive("heading", { level: 3 })}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleHeading({ level: 3 }).run())}
            >
              <Heading3 className="size-4" />
            </ToolbarButton>
            <span aria-hidden="true" className="mx-1 h-5 border-l" />
            <ToolbarButton
              label="Bold"
              active={editor.isActive("bold")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleBold().run())}
            >
              <Bold className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Italic"
              active={editor.isActive("italic")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleItalic().run())}
            >
              <Italic className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Underline"
              active={editor.isActive("underline")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleUnderline().run())}
            >
              <UnderlineIcon className="size-4" />
            </ToolbarButton>
            <span aria-hidden="true" className="mx-1 h-5 border-l" />
            <ToolbarButton
              label="Bullet list"
              active={editor.isActive("bulletList")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleBulletList().run())}
            >
              <List className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Numbered list"
              active={editor.isActive("orderedList")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleOrderedList().run())}
            >
              <ListOrdered className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Blockquote"
              active={editor.isActive("blockquote")}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().toggleBlockquote().run())}
            >
              <Quote className="size-4" />
            </ToolbarButton>
            <span aria-hidden="true" className="mx-1 h-5 border-l" />
            <ToolbarButton
              label="Undo"
              toggleable={false}
              disabled={!canEdit || !editor.can().undo()}
              onClick={toggle(() => editor.chain().focus().undo().run())}
            >
              <Undo2 className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Redo"
              toggleable={false}
              disabled={!canEdit || !editor.can().redo()}
              onClick={toggle(() => editor.chain().focus().redo().run())}
            >
              <Redo2 className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Clear formatting"
              toggleable={false}
              disabled={!canEdit}
              onClick={toggle(() => editor.chain().focus().clearNodes().unsetAllMarks().run())}
            >
              <RemoveFormatting className="size-4" />
            </ToolbarButton>
          </div>
        </div>
      )}
      <EditorContent editor={editor} className="flex min-h-0 flex-1 flex-col" />
    </div>
  );
}
