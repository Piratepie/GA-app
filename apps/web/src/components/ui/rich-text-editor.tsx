import Image from '@tiptap/extension-image';
import { type Editor, EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  type LucideIcon,
  Quote,
  Redo2,
  Undo2,
} from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUploadImage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { Button } from './button';
import { Dialog, DialogContent, DialogTitle } from './dialog';
import { Field } from './field';
import { Input } from './input';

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
      Image,
    ],
    content: value,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: 'rich-text min-h-48 px-3 py-2 focus:outline-none',
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : current.getHTML()),
  });

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground" aria-hidden="true">
        {label}
      </p>
      <div className="overflow-hidden rounded-lg border border-input-border bg-background focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
        <Toolbar editor={editor} allowImages={allowImages} />
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

function Toolbar({ editor, allowImages }: { editor: Editor; allowImages: boolean }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const fileInput = useRef<HTMLInputElement>(null);
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      h2: current.isActive('heading', { level: 2 }),
      h3: current.isActive('heading', { level: 3 }),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      link: current.isActive('link'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  const insertImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const image = await apiUploadImage(file);
      editor.chain().focus().setImage({ src: image.url, alt: '' }).run();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const run = () => editor.chain().focus();

  return (
    <div
      role="toolbar"
      aria-label={t('editor.toolbar')}
      className="flex flex-wrap gap-0.5 border-b border-border bg-surface p-1"
    >
      <Tool
        icon={Bold}
        label={t('editor.bold')}
        pressed={active.bold}
        onClick={() => run().toggleBold().run()}
      />
      <Tool
        icon={Italic}
        label={t('editor.italic')}
        pressed={active.italic}
        onClick={() => run().toggleItalic().run()}
      />
      <Tool
        icon={Heading2}
        label={t('editor.heading')}
        pressed={active.h2}
        onClick={() => run().toggleHeading({ level: 2 }).run()}
      />
      <Tool
        icon={Heading3}
        label={t('editor.subheading')}
        pressed={active.h3}
        onClick={() => run().toggleHeading({ level: 3 }).run()}
      />
      <Tool
        icon={List}
        label={t('editor.bulletList')}
        pressed={active.bulletList}
        onClick={() => run().toggleBulletList().run()}
      />
      <Tool
        icon={ListOrdered}
        label={t('editor.orderedList')}
        pressed={active.orderedList}
        onClick={() => run().toggleOrderedList().run()}
      />
      <Tool
        icon={Quote}
        label={t('editor.quote')}
        pressed={active.blockquote}
        onClick={() => run().toggleBlockquote().run()}
      />
      <Tool
        icon={LinkIcon}
        label={t('editor.link')}
        pressed={active.link}
        onClick={() => setLinking(true)}
      />
      {allowImages && (
        <Tool
          icon={ImagePlus}
          label={t('editor.image')}
          onClick={() => fileInput.current?.click()}
        />
      )}
      <Tool
        icon={Undo2}
        label={t('editor.undo')}
        disabled={!active.canUndo}
        onClick={() => run().undo().run()}
      />
      <Tool
        icon={Redo2}
        label={t('editor.redo')}
        disabled={!active.canRedo}
        onClick={() => run().redo().run()}
      />
      {allowImages && (
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label={t('editor.image')}
          className="hidden"
          onChange={(event) => {
            void insertImage(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      )}
      {error && (
        <p role="alert" className="w-full px-2 py-1 text-xs text-destructive">
          {error}
        </p>
      )}
      {linking && <LinkDialog editor={editor} onClose={() => setLinking(false)} />}
    </div>
  );
}

function Tool({
  icon: Icon,
  label,
  pressed,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-md disabled:cursor-default disabled:opacity-40',
        pressed ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-border',
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const [href, setHref] = useState<string>(String(editor.getAttributes('link').href ?? ''));

  const save = (event: FormEvent) => {
    event.preventDefault();
    // The dialog is rendered in a portal, but its submit would still reach the form around the editor
    event.stopPropagation();
    const chain = editor.chain().focus().extendMarkRange('link');
    const url = href.trim();
    if (!url) {
      chain.unsetLink().run();
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      chain
        .insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] })
        .run();
    } else {
      chain.setLink({ href: url }).run();
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t('editor.link')}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={save}>
          <Field id="editor-link" label={t('editor.linkUrl')} hint={t('editor.linkHint')}>
            <Input
              id="editor-link"
              value={href}
              onChange={(event) => setHref(event.target.value)}
              placeholder="https://"
              pattern="(https?://|mailto:).+"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.confirm')}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
