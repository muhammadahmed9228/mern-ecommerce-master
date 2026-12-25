import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { uploadImageApi } from "../api/adminApi";

const EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, defaultProtocol: "https" } }),
  Image,
];

const BUTTONS = [
  { label: "Bold", text: <strong>B</strong>, isActive: (editor) => editor.isActive("bold"), run: (chain) => chain.toggleBold() },
  { label: "Italic", text: <em className="font-serif">I</em>, isActive: (editor) => editor.isActive("italic"), run: (chain) => chain.toggleItalic() },
  { label: "Heading", text: "Heading", isActive: (editor) => editor.isActive("heading", { level: 2 }), run: (chain) => chain.toggleHeading({ level: 2 }) },
  { label: "Subheading", text: "Subheading", isActive: (editor) => editor.isActive("heading", { level: 3 }), run: (chain) => chain.toggleHeading({ level: 3 }) },
  { label: "Bulleted list", text: "List", isActive: (editor) => editor.isActive("bulletList"), run: (chain) => chain.toggleBulletList() },
  { label: "Numbered list", text: "1. 2. 3.", isActive: (editor) => editor.isActive("orderedList"), run: (chain) => chain.toggleOrderedList() },
  { label: "Quote", text: "Quote", isActive: (editor) => editor.isActive("blockquote"), run: (chain) => chain.toggleBlockquote() },
];

const TOOL = "cursor-pointer px-2.5 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const getToolClass = (isActive) => `${TOOL} ${isActive ? "bg-brand-dark text-white" : "text-neutral-800 hover:bg-neutral-200"}`;

// `onChange` receives the article as HTML. The server cleans it again.
export default function RichTextEditor({ label, initialHtml, onChange }) {
  const fileInput = useRef(null);
  const [link, setLink] = useState(null); // The address being typed, or null
  const [isUploading, setIsUploading] = useState(false);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: initialHtml,
    editorProps: { attributes: { "aria-label": label, role: "textbox", "aria-multiline": "true", class: "article-content min-h-80 px-5 py-4 outline-none" } },
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? "" : current.getHTML().replace(/(<p><\/p>)+$/, "")),
  });
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      tools: BUTTONS.map(({ isActive }) => isActive(current)),
      link: current.isActive("link"),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  const saveLink = () => {
    const chain = editor.chain().focus().extendMarkRange("link");
    const href = link.trim();
    if (!href) chain.unsetLink().run();
    else {
      const address = /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : `https://${href}`;
      // With nothing selected, the address itself becomes the text
      if (editor.state.selection.empty && !editor.isActive("link")) chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href: address } }] }).run();
      else chain.setLink({ href: address }).run();
    }
    setLink(null);
  };

  const handleImage = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const { data } = await uploadImageApi(file);
      editor.chain().focus().setImage({ src: data.url, alt: "" }).run();
    } catch (error) {
      toast.error(error.message || "Image upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <div className="mt-1 border border-neutral-300 bg-white focus-within:border-brand-dark">
        <div role="toolbar" aria-label="Formatting" className="sticky top-0 z-10 flex flex-wrap gap-0.5 border-b border-neutral-300 bg-neutral-50 p-1">
          {BUTTONS.map(({ label: name, text, run }, index) => (
            <button key={name} type="button" aria-label={name} title={name} aria-pressed={active.tools[index]} onClick={() => run(editor.chain().focus()).run()} className={getToolClass(active.tools[index])}>{text}</button>
          ))}
          <button type="button" aria-pressed={active.link} onClick={() => setLink(link === null ? editor.getAttributes("link").href || "" : null)} className={getToolClass(active.link)}>Link</button>
          <button type="button" onClick={() => fileInput.current.click()} disabled={isUploading} className={getToolClass(false)}>{isUploading ? "Uploading..." : "Image"}</button>
          <span className="flex-1" />
          <button type="button" onClick={() => editor.chain().focus().undo().run()} disabled={!active.canUndo} className={getToolClass(false)}>Undo</button>
          <button type="button" onClick={() => editor.chain().focus().redo().run()} disabled={!active.canRedo} className={getToolClass(false)}>Redo</button>
          <input ref={fileInput} type="file" accept=".jpg,.jpeg,.png,.webp" onChange={handleImage} aria-label="Add an image to the article" className="hidden" />
        </div>
        {link !== null && (
          <div className="flex flex-wrap gap-2 border-b border-neutral-300 bg-neutral-50 p-2">
            <input
              type="text"
              autoFocus
              aria-label="Link address"
              placeholder="https://"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveLink();
                } else if (event.key === "Escape") setLink(null);
              }}
              className="min-w-48 flex-1 border border-neutral-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
            />
            <button type="button" onClick={saveLink} className={`${TOOL} bg-brand-dark text-white hover:bg-brand-primary`}>{link.trim() ? "Add link" : "Remove link"}</button>
          </div>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
