import { type Editor, useEditorState } from '@tiptap/react';
import type { ParseKeys } from 'i18next';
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
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components/ui/fields';
import { cn } from '@/lib/cn';
import { apiUploadImage } from '@/lib/uploads';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { FormDialog } from './form-dialog';

type Chain = ReturnType<Editor['chain']>;

/** What a button of the toolbar switches on and off. */
const MARKS: readonly {
  id: string;
  icon: LucideIcon;
  label: ParseKeys;
  isActive: [name: string, attributes?: object];
  toggle: (chain: Chain) => Chain;
}[] = [
  {
    id: 'bold',
    icon: Bold,
    label: 'editor.bold',
    isActive: ['bold'],
    toggle: (chain) => chain.toggleBold(),
  },
  {
    id: 'italic',
    icon: Italic,
    label: 'editor.italic',
    isActive: ['italic'],
    toggle: (chain) => chain.toggleItalic(),
  },
  {
    id: 'h2',
    icon: Heading2,
    label: 'editor.heading',
    isActive: ['heading', { level: 2 }],
    toggle: (chain) => chain.toggleHeading({ level: 2 }),
  },
  {
    id: 'h3',
    icon: Heading3,
    label: 'editor.subheading',
    isActive: ['heading', { level: 3 }],
    toggle: (chain) => chain.toggleHeading({ level: 3 }),
  },
  {
    id: 'bulletList',
    icon: List,
    label: 'editor.bulletList',
    isActive: ['bulletList'],
    toggle: (chain) => chain.toggleBulletList(),
  },
  {
    id: 'orderedList',
    icon: ListOrdered,
    label: 'editor.orderedList',
    isActive: ['orderedList'],
    toggle: (chain) => chain.toggleOrderedList(),
  },
  {
    id: 'blockquote',
    icon: Quote,
    label: 'editor.quote',
    isActive: ['blockquote'],
    toggle: (chain) => chain.toggleBlockquote(),
  },
];

export function RichTextToolbar({ editor, allowImages }: { editor: Editor; allowImages: boolean }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const fileInput = useRef<HTMLInputElement>(null);
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      marks: Object.fromEntries(
        MARKS.map(({ id, isActive }) => [id, current.isActive(...isActive)]),
      ),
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
      className="flex gap-0.5 overflow-x-auto border-b border-border bg-surface p-1"
    >
      {MARKS.map(({ id, icon, label, toggle }) => (
        <Tool
          key={id}
          icon={icon}
          label={t(label)}
          pressed={active.marks[id]}
          onClick={() => toggle(run()).run()}
        />
      ))}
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
        <p role="alert" className="shrink-0 self-center px-2 py-1 text-xs text-danger">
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
        'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md disabled:cursor-default disabled:opacity-40 sm:pointer-fine:size-8',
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

  const save = () => {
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
  };

  return (
    <FormDialog
      title={t('editor.link')}
      className="max-w-md"
      submitLabel={t('common.confirm')}
      onSubmit={save}
      onClose={onClose}
    >
      <TextField
        id="editor-link"
        label={t('editor.linkUrl')}
        hint={t('editor.linkHint')}
        value={href}
        onChange={setHref}
        placeholder="https://"
        pattern="(https?://|mailto:).+"
      />
    </FormDialog>
  );
}
