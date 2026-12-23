"use client";

import type { ReactNode } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";

type Props = {
  onChange: (html: string, isEmpty: boolean) => void;
};

export function RichTextEditor({ onChange }: Props) {
  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: "tiptap min-h-64 px-4 py-3 text-sm text-gray-900 outline-none" },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML(), editor.isEmpty),
  });

  return (
    <div className="rounded-xl bg-gray-50">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return <div className="h-12" />;

  const run = () => editor.chain().focus();

  return (
    <div className="m-2 flex flex-wrap items-center gap-1 rounded-lg bg-white px-2 py-1">
      <ToolButton label="Undo" onClick={() => run().undo().run()}>
        <Undo2 size={15} />
      </ToolButton>
      <ToolButton label="Redo" onClick={() => run().redo().run()}>
        <Redo2 size={15} />
      </ToolButton>
      <Divider />
      <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => run().toggleBold().run()}>
        <Bold size={15} />
      </ToolButton>
      <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => run().toggleItalic().run()}>
        <Italic size={15} />
      </ToolButton>
      <ToolButton
        label="Underline"
        active={editor.isActive("underline")}
        onClick={() => run().toggleUnderline().run()}
      >
        <Underline size={15} />
      </ToolButton>
      <ToolButton
        label="Strikethrough"
        active={editor.isActive("strike")}
        onClick={() => run().toggleStrike().run()}
      >
        <Strikethrough size={15} />
      </ToolButton>
      <Divider />
      <ToolButton
        label="Bullet list"
        active={editor.isActive("bulletList")}
        onClick={() => run().toggleBulletList().run()}
      >
        <List size={15} />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        active={editor.isActive("orderedList")}
        onClick={() => run().toggleOrderedList().run()}
      >
        <ListOrdered size={15} />
      </ToolButton>
      <ToolButton
        label="Quote"
        active={editor.isActive("blockquote")}
        onClick={() => run().toggleBlockquote().run()}
      >
        <Quote size={15} />
      </ToolButton>
    </div>
  );
}

function ToolButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`rounded p-1.5 transition ${
        active ? "bg-gray-100 text-gray-900" : "text-gray-500 hover:bg-gray-50"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-4 w-px bg-gray-200" />;
}