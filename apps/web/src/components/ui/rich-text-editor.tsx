import Image from '@tiptap/extension-image';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { RichTextToolbar } from './rich-text-toolbar';

/** Editor for formatted text. Its value is HTML, which the server cleans again when saving. */
export function RichTextEditor({
  label,
  value,
  onChange,
  allowImages = true,
}: {
  label: string;
  value: string;
  onChange: (html: string) => void;
  /** Set to false where people write who may not upload images. */
  allowImages?: boolean;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          defaultProtocol: 'https',
          protocols: ['http', 'https', 'mailto'],
        },
      }),
      ...(allowImages ? [Image] : []),
    ],
    content: value,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class:
          'rich-text max-h-[max(9rem,calc(100dvh-37rem))] min-h-28 sm:max-h-[max(9rem,calc(100dvh-32rem))] overflow-y-auto px-3 py-2 focus:outline-none sm:min-h-36',
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : current.getHTML()),
  });

  return (
    <div className="space-y-1.5">
      <p className="text-sm leading-snug font-semibold text-foreground" aria-hidden="true">
        {label}
      </p>
      <div className="overflow-hidden rounded-control border border-input-border bg-background focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
        <RichTextToolbar editor={editor} allowImages={allowImages} />
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
