"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import {
  ArrowDownUp, ArrowLeftRight, ChevronDown, Crop, Download, Expand, FlipHorizontal2, Frame,
  Image as ImageIcon, Maximize2, Minus, Palette, Pencil, Plus, Redo2, RotateCcw, RotateCw,
  Shapes, SlidersHorizontal, Sparkles, Square, Sticker, Trash2, Type, Undo2, Upload, Wand2,
} from "lucide-react";
import { removeBackground } from "@/utils/api";
import styles from "./image-editor.module.css";
import RecommendedTools from "@/components/recommendations/RecommendedTools";

type Tool = "adjust" | "crop" | "resize" | "flip" | "filters" | "effects" | "text" | "draw" | "shapes" | "stickers" | "frames" | "watermark" | "background";
type Format = "png" | "jpeg" | "webp";
type Point = { x: number; y: number };
type Adjustments = { brightness: number; contrast: number; saturation: number; exposure: number; highlights: number; shadows: number; temperature: number; tint: number; blur: number; sharpen: number; vignette: number };
type EditorObject = { id: number; kind: "text" | "shape" | "sticker" | "watermark"; x: number; y: number; scale: number; rotate: number; text?: string; color?: string; shape?: "rect" | "circle" | "star"; emoji?: string; opacity: number };
type DrawPath = { points: Point[]; color: string; size: number };
type Aspect = "free" | "custom" | "1:1" | "16:9" | "4:3" | "3:4" | "9:16";
type Snapshot = { adjustments: Adjustments; rotation: number; flipX: boolean; flipY: boolean; crop: { x: number; y: number; width: number; height: number }; output: { width: number; height: number }; objects: EditorObject[]; drawPaths: DrawPath[]; selectedFilter: string; filterIntensity: number };

const initialAdjustments: Adjustments = { brightness: 0, contrast: 0, saturation: 0, exposure: 0, highlights: 0, shadows: 0, temperature: 0, tint: 0, blur: 0, sharpen: 0, vignette: 0 };
const toolGroups: Array<{ title: string; items: Array<{ id: Tool; label: string; icon: typeof Crop }> }> = [
  { title: "Basics", items: [{ id: "crop", label: "Crop & Rotate", icon: Crop }, { id: "resize", label: "Resize", icon: Expand }, { id: "flip", label: "Flip", icon: FlipHorizontal2 }] },
  { title: "Enhance", items: [{ id: "adjust", label: "Adjust", icon: SlidersHorizontal }, { id: "filters", label: "Filters", icon: Palette }, { id: "effects", label: "Effects", icon: Sparkles }] },
  { title: "Add", items: [{ id: "text", label: "Text", icon: Type }, { id: "draw", label: "Draw", icon: Pencil }, { id: "shapes", label: "Shapes", icon: Shapes }, { id: "stickers", label: "Stickers", icon: Sticker }, { id: "frames", label: "Frames", icon: Frame }, { id: "watermark", label: "Watermark", icon: ImageIcon }] },
  { title: "Other", items: [{ id: "background", label: "Background Remover", icon: Wand2 }] },
];

const filters: Array<{ name: string; value: string }> = [
  { name: "Original", value: "none" }, { name: "Vivid", value: "saturate(1.55) contrast(1.1)" }, { name: "Warm", value: "sepia(.25) saturate(1.3)" }, { name: "Cool", value: "saturate(.9) hue-rotate(15deg)" },
  { name: "Mono", value: "grayscale(1)" }, { name: "Sepia", value: "sepia(.85)" }, { name: "Vintage", value: "sepia(.35) contrast(.9) saturate(.8)" }, { name: "Retro", value: "sepia(.3) hue-rotate(-12deg) saturate(1.5)" },
  { name: "Cinematic", value: "contrast(1.25) saturate(1.18) hue-rotate(-4deg)" }, { name: "Matte", value: "contrast(.82) saturate(.78) brightness(1.08)" }, { name: "Fade", value: "contrast(.8) brightness(1.12) saturate(.7)" }, { name: "Dramatic", value: "contrast(1.5) saturate(1.1)" },
  { name: "High Contrast", value: "contrast(1.75)" }, { name: "Soft", value: "contrast(.88) brightness(1.04) saturate(.9)" }, { name: "Noir", value: "grayscale(1) contrast(1.35)" }, { name: "Vibrant", value: "saturate(1.9) contrast(1.15)" },
  { name: "Golden Hour", value: "sepia(.22) saturate(1.5) hue-rotate(-8deg) brightness(1.08)" }, { name: "Pastel", value: "saturate(.72) brightness(1.15) contrast(.82)" }, { name: "Black & White", value: "grayscale(1) contrast(1.1)" }, { name: "Natural", value: "saturate(1.08) contrast(1.03)" },
];
const snapshotFor = (state: Snapshot): Snapshot => JSON.parse(JSON.stringify(state)) as Snapshot;

interface ImageEditorProps {
  pageTitle?: string;
  pageDescription?: string;
  backHref?: string;
  backLabel?: string;
  recommendationToolId?: string;
}

export default function ImageEditor({ pageTitle = "Image Editor", pageDescription = "Crop, adjust, filter and annotate your image without leaving the page.", backHref = "/conversion?category=image-tools", backLabel = "Back to image tools", recommendationToolId = "image-editor" }: ImageEditorProps) {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef<Point[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [tool, setTool] = useState<Tool>("adjust");
  const [adjustments, setAdjustments] = useState<Adjustments>(initialAdjustments);
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 1, height: 1 });
  const [output, setOutput] = useState({ width: 1200, height: 900 });
  const [objects, setObjects] = useState<EditorObject[]>([]);
  const [drawPaths, setDrawPaths] = useState<DrawPath[]>([]);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [zoom, setZoom] = useState(40);
  const [fit, setFit] = useState(true);
  const [format, setFormat] = useState<Format>("jpeg");
  const [quality, setQuality] = useState(0.9);
  const [selectedFilter, setSelectedFilter] = useState("none");
  const [filterIntensity, setFilterIntensity] = useState(100);
  const [status, setStatus] = useState("");
  const [textValue, setTextValue] = useState("Your text");
  const [textColor, setTextColor] = useState("#078c91");
  const [brushColor, setBrushColor] = useState("#078c91");
  const [brushSize, setBrushSize] = useState(6);
  const [aspect, setAspect] = useState<Aspect>("free");
  const [customRatio, setCustomRatio] = useState({ width: 5, height: 7 });
  const [cropDraft, setCropDraft] = useState({ x: 0, y: 0, width: 1, height: 1 });
  const [cropAction, setCropAction] = useState<{ type: "draw" | "move" | "resize"; edge?: string; start: Point; base: typeof cropDraft } | null>(null);
  const [compare, setCompare] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState<Point | null>(null);
  const [selectedObject, setSelectedObject] = useState<number | null>(null);

  const snapshot = useCallback((): Snapshot => snapshotFor({ adjustments, rotation, flipX, flipY, crop, output, objects, drawPaths, selectedFilter, filterIntensity }), [adjustments, rotation, flipX, flipY, crop, output, objects, drawPaths, selectedFilter, filterIntensity]);
  const commit = useCallback((next: Partial<Snapshot>) => { setHistory((items) => [...items.slice(-29), snapshot()]); setFuture([]); if (next.adjustments) setAdjustments(next.adjustments); if (typeof next.rotation === "number") setRotation(next.rotation); if (typeof next.flipX === "boolean") setFlipX(next.flipX); if (typeof next.flipY === "boolean") setFlipY(next.flipY); if (next.crop) { setCrop(next.crop); setCropDraft(next.crop); } if (next.output) setOutput(next.output); if (next.objects) setObjects(next.objects); if (next.selectedFilter) setSelectedFilter(next.selectedFilter); if (typeof next.filterIntensity === "number") setFilterIntensity(next.filterIntensity); }, [snapshot]);
  const restore = useCallback((s: Snapshot) => { setAdjustments(s.adjustments); setRotation(s.rotation); setFlipX(s.flipX); setFlipY(s.flipY); setCrop(s.crop); setCropDraft(s.crop); setOutput(s.output); setObjects(s.objects); setDrawPaths(s.drawPaths || []); setSelectedFilter(s.selectedFilter || "none"); setFilterIntensity(s.filterIntensity ?? 100); }, []);

  const loadFile = useCallback((nextFile: File) => {
    if (!nextFile.type.startsWith("image/")) { setStatus("Please choose a PNG, JPEG, WEBP, GIF or SVG image."); return; }
    const url = URL.createObjectURL(nextFile); const img = new Image(); img.onload = () => { imageRef.current = img; setFile(nextFile); setSourceUrl(url); setOutput({ width: img.naturalWidth, height: img.naturalHeight }); setCrop({ x: 0, y: 0, width: 1, height: 1 }); setAdjustments(initialAdjustments); setObjects([]); setDrawPaths([]); setHistory([]); setFuture([]); setStatus(""); }; img.onerror = () => { URL.revokeObjectURL(url); setStatus("This image could not be decoded. It may be corrupted."); }; img.src = url;
  }, []);
  useEffect(() => () => { if (sourceUrl) URL.revokeObjectURL(sourceUrl); }, [sourceUrl]);
  useEffect(() => {
    const requestedTool = new URLSearchParams(window.location.search).get("tool") as Tool | null;
    const pathTool: Tool | null = pathname.endsWith("/crop") ? "crop" : pathname.endsWith("/resize") ? "resize" : null;
    const nextTool = requestedTool || pathTool;
    if (nextTool && toolGroups.some((group) => group.items.some((item) => item.id === nextTool))) setTool(nextTool);
  }, [pathname]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get("fileUrl");
    const filename = params.get("filename");
    if (!fileUrl || !filename || file) return;

    let cancelled = false;
    const extension = filename.split(".").pop()?.toLowerCase() || "";
    const extensionMime: Record<string, string> = {
      apng: "image/apng", avif: "image/avif", bmp: "image/bmp", gif: "image/gif", heic: "image/heic",
      heif: "image/heif", ico: "image/x-icon", jfif: "image/jpeg", jpe: "image/jpeg", jpeg: "image/jpeg",
      jpg: "image/jpeg", jxl: "image/jxl", png: "image/png", svg: "image/svg+xml", tif: "image/tiff",
      tiff: "image/tiff", webp: "image/webp",
    };

    (async () => {
      try {
        setStatus("Opening image…");
        const response = await fetch(fileUrl, { credentials: "omit" });
        if (!response.ok) throw new Error(`Unable to fetch the received image (${response.status}).`);
        const blob = await response.blob();
        const type = blob.type.startsWith("image/") ? blob.type : extensionMime[extension] || blob.type;
        if (!type.startsWith("image/")) throw new Error("This received file is not a supported image.");
        if (!cancelled) loadFile(new File([blob], filename, { type }));
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "Unable to open the received image.");
      }
    })();

    return () => { cancelled = true; };
  }, [file, loadFile]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current; const image = imageRef.current; if (!canvas || !image) return;
    const previewCrop = tool === "crop" ? { x: 0, y: 0, width: 1, height: 1 } : crop;
    const targetW = Math.max(1, Math.round(output.width * previewCrop.width)); const targetH = Math.max(1, Math.round(output.height * previewCrop.height)); canvas.width = targetW; canvas.height = targetH;
    const ctx = canvas.getContext("2d"); if (!ctx) return; ctx.clearRect(0, 0, targetW, targetH); ctx.save();
    ctx.translate(targetW / 2, targetH / 2); ctx.rotate((rotation * Math.PI) / 180); ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    const sourceX = image.naturalWidth * previewCrop.x; const sourceY = image.naturalHeight * previewCrop.y; const sourceW = image.naturalWidth * previewCrop.width; const sourceH = image.naturalHeight * previewCrop.height;
    const brightness = 100 + adjustments.brightness + adjustments.exposure * 0.7 + adjustments.highlights * 0.25 + adjustments.shadows * 0.25; const contrast = 100 + adjustments.contrast + adjustments.sharpen * 0.2; const saturation = 100 + adjustments.saturation;
    const temperature = adjustments.temperature * 0.12; const tint = Math.abs(adjustments.tint) / 500;
    const filterValue = compare ? "none" : filters.find((f) => f.value === selectedFilter)?.value || "none";
    const intensity = filterIntensity / 100;
    ctx.filter = `${filterValue === "none" ? "" : filterValue.replace(/([0-9.]+)/g, (value) => String(Number(value) * intensity))} brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) hue-rotate(${temperature}deg) sepia(${tint}) blur(${adjustments.blur / 10}px)`;
    const rotated = Math.abs(rotation % 180) === 90; const drawW = rotated ? targetH : targetW; const drawH = rotated ? targetW : targetH; ctx.drawImage(image, sourceX, sourceY, sourceW, sourceH, -drawW / 2, -drawH / 2, drawW, drawH); ctx.restore();
    if (adjustments.vignette) { const gradient = ctx.createRadialGradient(targetW / 2, targetH / 2, Math.min(targetW, targetH) * .2, targetW / 2, targetH / 2, Math.max(targetW, targetH) * .7); gradient.addColorStop(0, "transparent"); gradient.addColorStop(1, `rgba(0,0,0,${adjustments.vignette / 200})`); ctx.fillStyle = gradient; ctx.fillRect(0, 0, targetW, targetH); }
    drawPaths.forEach((path) => { if (path.points.length < 2) return; ctx.save(); ctx.strokeStyle = path.color; ctx.lineWidth = path.size; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); path.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.stroke(); ctx.restore(); });
    objects.forEach((object) => { ctx.save(); ctx.translate(object.x * targetW, object.y * targetH); ctx.rotate((object.rotate * Math.PI) / 180); ctx.globalAlpha = object.opacity; ctx.scale(object.scale, object.scale); if (object.kind === "text" || object.kind === "watermark") { ctx.fillStyle = object.color || "#078c91"; ctx.font = object.kind === "watermark" ? "600 22px Space Grotesk" : "600 42px Space Grotesk"; ctx.textAlign = "center"; ctx.fillText(object.text || "", 0, 0); } else if (object.kind === "sticker") { ctx.font = "56px sans-serif"; ctx.textAlign = "center"; ctx.fillText(object.emoji || "✨", 0, 0); } else { ctx.fillStyle = object.color || "#078c91"; if (object.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill(); } else if (object.shape === "star") { ctx.font = "90px sans-serif"; ctx.textAlign = "center"; ctx.fillText("★", 0, 30); } else ctx.fillRect(-60, -40, 120, 80); } ctx.restore(); });
  }, [adjustments, compare, crop, drawPaths, filterIntensity, flipX, flipY, objects, output, rotation, selectedFilter, tool]);
  useEffect(() => { draw(); }, [draw]);

  const undo = () => { const previous = history.at(-1); if (!previous) return; setFuture((items) => [snapshot(), ...items]); setHistory((items) => items.slice(0, -1)); restore(previous); };
  const redo = () => { const next = future[0]; if (!next) return; setHistory((items) => [...items, snapshot()]); setFuture((items) => items.slice(1)); restore(next); };
  const reset = () => { setDrawPaths([]); setSelectedFilter("none"); setFilterIntensity(100); commit({ adjustments: initialAdjustments, rotation: 0, flipX: false, flipY: false, crop: { x: 0, y: 0, width: 1, height: 1 }, output: imageRef.current ? { width: imageRef.current.naturalWidth, height: imageRef.current.naturalHeight } : output, objects: [] }); };
  const backToOriginal = () => { if (!imageRef.current) return; commit({ adjustments: initialAdjustments, rotation: 0, flipX: false, flipY: false, crop: { x: 0, y: 0, width: 1, height: 1 }, output: { width: imageRef.current.naturalWidth, height: imageRef.current.naturalHeight }, objects: [], drawPaths: [], selectedFilter: "none", filterIntensity: 100 }); setPan({ x: 0, y: 0 }); };
  const applyCrop = () => { let next = { ...cropDraft }; if (aspect !== "free" && aspect !== "custom") { const [w, h] = aspect.split(":").map(Number); const ratio = w / h; const current = next.width / next.height; if (current > ratio) { const width = next.height * ratio; next = { ...next, x: next.x + (next.width - width) / 2, width }; } else { const height = next.width / ratio; next = { ...next, y: next.y + (next.height - height) / 2, height }; } } if (aspect === "custom") { const ratio = customRatio.width / Math.max(1, customRatio.height); const current = next.width / next.height; if (current > ratio) { const width = next.height * ratio; next = { ...next, x: next.x + (next.width - width) / 2, width }; } else { const height = next.width / ratio; next = { ...next, y: next.y + (next.height - height) / 2, height }; } } commit({ crop: next }); setTool("adjust"); };
  const cancelCrop = () => { setCropDraft(crop); setTool("adjust"); };
  const addObject = (kind: EditorObject["kind"], extra: Partial<EditorObject> = {}) => commit({ objects: [...objects, { id: Date.now(), kind, x: .5, y: .5, scale: 1, rotate: 0, opacity: kind === "watermark" ? .45 : 1, text: textValue, color: textColor, shape: "rect", emoji: "✨", ...extra }] });
  const onCanvasPointer = (event: React.PointerEvent<HTMLCanvasElement>) => { if (tool !== "draw") return; const rect = event.currentTarget.getBoundingClientRect(); drawingRef.current.push({ x: ((event.clientX - rect.left) / rect.width) * event.currentTarget.width, y: ((event.clientY - rect.top) / rect.height) * event.currentTarget.height }); event.currentTarget.setPointerCapture(event.pointerId); };
  const onCanvasMove = (event: React.PointerEvent<HTMLCanvasElement>) => { if (tool !== "draw" || drawingRef.current.length === 0) return; const rect = event.currentTarget.getBoundingClientRect(); const point = { x: ((event.clientX - rect.left) / rect.width) * event.currentTarget.width, y: ((event.clientY - rect.top) / rect.height) * event.currentTarget.height }; const ctx = event.currentTarget.getContext("2d"); if (!ctx) return; const prev = drawingRef.current.at(-1)!; ctx.strokeStyle = brushColor; ctx.lineWidth = brushSize; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(point.x, point.y); ctx.stroke(); drawingRef.current.push(point); };
  const endDrawing = () => { if (drawingRef.current.length) { const points = drawingRef.current; drawingRef.current = []; setHistory((items) => [...items.slice(-29), snapshot()]); setFuture([]); setDrawPaths((paths) => [...paths, { points, color: brushColor, size: brushSize }]); } };
  const download = () => { const canvas = canvasRef.current; if (!canvas) return; const mime = format === "png" ? "image/png" : `image/${format}`; const link = document.createElement("a"); link.download = `${file?.name.replace(/\.[^.]+$/, "") || "zipdrop-edit"}.${format === "jpeg" ? "jpg" : format}`; link.href = canvas.toDataURL(mime, format === "png" ? undefined : quality); link.click(); };
  const backgroundRemoval = async () => { if (!file) return; setStatus("Removing background…"); try { const result = await removeBackground(file); const nextFile = new File([result.blob], file.name.replace(/\.[^.]+$/, "") + ".png", { type: "image/png" }); loadFile(nextFile); setStatus("Background removed. You can continue editing locally."); } catch (error) { setStatus(error instanceof Error ? error.message : "Background removal failed."); } };
  const canvasPoint = (event: { clientX: number; clientY: number; currentTarget: Element }): Point => { const rect = event.currentTarget.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }; };
  const beginCrop = (event: React.PointerEvent<HTMLDivElement>) => { if (tool !== "crop") return; const point = canvasPoint(event); setCropAction({ type: "draw", start: point, base: cropDraft }); event.currentTarget.setPointerCapture(event.pointerId); };
  const moveCrop = (event: React.PointerEvent<HTMLDivElement>) => { if (!cropAction) return; const point = canvasPoint(event); if (cropAction.type === "draw") setCropDraft({ x: Math.min(cropAction.start.x, point.x), y: Math.min(cropAction.start.y, point.y), width: Math.abs(point.x - cropAction.start.x), height: Math.abs(point.y - cropAction.start.y) }); else if (cropAction.type === "move") setCropDraft({ ...cropAction.base, x: Math.max(0, Math.min(1 - cropAction.base.width, cropAction.base.x + point.x - cropAction.start.x)), y: Math.max(0, Math.min(1 - cropAction.base.height, cropAction.base.y + point.y - cropAction.start.y)) }); };
  const endCrop = () => { if (cropAction) { setCropAction(null); setCropDraft((value) => ({ ...value, width: Math.max(.02, value.width), height: Math.max(.02, value.height) })); } };
  const beginPan = (event: React.PointerEvent<HTMLDivElement>) => { if (fit || tool === "crop") return; setPanning({ x: event.clientX - pan.x, y: event.clientY - pan.y }); event.currentTarget.setPointerCapture(event.pointerId); };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => { if (panning) setPan({ x: event.clientX - panning.x, y: event.clientY - panning.y }); };
  const endPan = () => setPanning(null);
  const iconForTool = useMemo(() => new Map(toolGroups.flatMap((group) => group.items.map((item) => [item.id, item.icon]))), []);

  return <><Navbar /><main className="zd-tool-shell"><div className="zd-tool-container"><UnifiedToolHeader backHref={backHref} backLabel={backLabel} icon={<ImageIcon size={28} strokeWidth={2} />} title={pageTitle} description={pageDescription} relatedLinks={[{ href: "/image-tools/editor", label: "Image Editor" }, { href: "/image-tools/crop", label: "Image Cropper" }, { href: "/image-tools/resize", label: "Image Resizer" }]} /><div className={styles.editor}>
    <div className={styles.top}><div className={styles.title}><span className={styles.titleIcon}><ImageIcon size={25} /></span><div><h1>Image Editor</h1><p>Crop, adjust, filter and annotate your image without leaving the page.</p></div></div><div className={styles.links}><Link href="/image-tools/editor?tool=crop">Image Cropper</Link><Link href="/image-tools/editor?tool=resize">Image Resizer</Link><Link href="/conversion?category=image-tools">All Image Tools</Link></div></div>
    {!file ? <div className={styles.empty} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const dropped = e.dataTransfer.files[0]; if (dropped) loadFile(dropped); }}><Upload size={42} /><h2>Drop an image to start editing</h2><p>PNG, JPEG, WEBP, GIF or SVG up to 20 MB. Your image stays in your browser.</p><button className={styles.primary} onClick={() => fileInputRef.current?.click()}>Choose Image</button><input ref={fileInputRef} hidden type="file" accept="image/*" onChange={(e) => { const selected = e.target.files?.[0]; if (selected) loadFile(selected); }} />{status && <p className={styles.error}>{status}</p>}</div> : <>
      <div className={styles.workspace}><aside className={styles.left}>{toolGroups.map((group) => <div key={group.title}><h3>{group.title}</h3>{group.items.map((item) => { const Icon = item.icon; return <button key={item.id} className={tool === item.id ? styles.activeTool : ""} onClick={() => setTool(item.id)}><Icon size={17} />{item.label}</button>; })}</div>)}</aside>
        <main className={styles.canvasPanel}><div className={styles.toolbar}><button onClick={undo} disabled={!history.length}><Undo2 size={17} />Undo</button><button onClick={redo} disabled={!future.length}><Redo2 size={17} />Redo</button><button onClick={() => setCompare((value) => !value)}>◐ Compare</button><button onClick={backToOriginal}><RotateCcw size={16} />Back to Original</button><span className={styles.zoomLabel}>Zoom</span><button onClick={() => { setFit(false); setZoom((value) => Math.max(10, value - 10)); }}><Minus size={16} /></button><span>{zoom}%</span><button onClick={() => { setFit(false); setZoom((value) => Math.min(300, value + 10)); }}><Plus size={16} /></button><button onClick={() => { setFit(true); setPan({ x: 0, y: 0 }); }}><Maximize2 size={16} />Fit</button><button className={styles.replace} onClick={() => fileInputRef.current?.click()}><Upload size={16} />Replace Image</button></div><div className={styles.canvasWrap} onWheel={(event) => { event.preventDefault(); setFit(false); setZoom((value) => Math.max(10, Math.min(300, value + (event.deltaY < 0 ? 10 : -10)))); }} onPointerDown={(event) => { beginCrop(event); beginPan(event); }} onPointerMove={(event) => { moveCrop(event); movePan(event); }} onPointerUp={() => { endCrop(); endPan(); }} style={{ cursor: tool === "crop" ? "crosshair" : zoom > 100 ? "grab" : "default" }}><div className={styles.canvasStage} style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${fit ? 1 : zoom / 100})` }}>{imageRef.current ? <canvas ref={canvasRef} onPointerDown={onCanvasPointer} onPointerMove={onCanvasMove} onPointerUp={endDrawing} /> : null}{tool === "crop" && <div className={styles.cropOverlay} style={{ left: `${cropDraft.x * 100}%`, top: `${cropDraft.y * 100}%`, width: `${cropDraft.width * 100}%`, height: `${cropDraft.height * 100}%` }} onPointerDown={(event) => { event.stopPropagation(); const wrap = event.currentTarget.parentElement?.parentElement; if (!wrap) return; const rect = wrap.getBoundingClientRect(); const point = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }; setCropAction({ type: "move", start: point, base: cropDraft }); }}><div className={styles.cropGrid} /><span className={styles.cropHandle} /><span className={styles.cropHandle} /><span className={styles.cropHandle} /><span className={styles.cropHandle} /></div>}</div></div><div className={styles.meta}>{output.width} × {output.height} · {file.type.split("/")[1]?.toUpperCase()} · {(file.size / 1048576).toFixed(1)} MB</div></main>
        <aside className={styles.right}><Panel tool={tool} adjustments={adjustments} setAdjustments={(next) => commit({ adjustments: next })} selectedFilter={selectedFilter} setSelectedFilter={setSelectedFilter} filterIntensity={filterIntensity} setFilterIntensity={setFilterIntensity} aspect={aspect} setAspect={setAspect} customRatio={customRatio} setCustomRatio={setCustomRatio} cropDraft={cropDraft} applyCrop={applyCrop} cancelCrop={cancelCrop} rotate={(degrees) => commit({ rotation: (rotation + degrees + 360) % 360 })} rotation={rotation} setRotation={(value) => commit({ rotation: value })} flipX={() => commit({ flipX: !flipX })} flipY={() => commit({ flipY: !flipY })} output={output} setOutput={(next) => commit({ output: next })} addObject={addObject} updateObject={(id, patch) => commit({ objects: objects.map((object) => object.id === id ? { ...object, ...patch } : object) })} textValue={textValue} setTextValue={setTextValue} textColor={textColor} setTextColor={setTextColor} brushColor={brushColor} setBrushColor={setBrushColor} brushSize={brushSize} setBrushSize={setBrushSize} backgroundRemoval={backgroundRemoval} status={status} reset={reset} download={download} format={format} setFormat={setFormat} quality={quality} setQuality={setQuality} objects={objects} selectedObject={selectedObject} setSelectedObject={setSelectedObject} removeObject={() => { if (selectedObject !== null) commit({ objects: objects.filter((object) => object.id !== selectedObject) }); }} iconForTool={iconForTool} /></aside>
      </div><input ref={fileInputRef} hidden type="file" accept="image/*" onChange={(e) => { const selected = e.target.files?.[0]; if (selected) loadFile(selected); }} />
    </>}
  </div><RecommendedTools toolId={recommendationToolId} /></div></main></>;
}

type PanelProps = { tool: Tool; adjustments: Adjustments; setAdjustments: (value: Adjustments) => void; selectedFilter: string; setSelectedFilter: (value: string) => void; filterIntensity: number; setFilterIntensity: (value: number) => void; aspect: Aspect; setAspect: (value: Aspect) => void; customRatio: { width: number; height: number }; setCustomRatio: (value: { width: number; height: number }) => void; cropDraft: { x: number; y: number; width: number; height: number }; applyCrop: () => void; cancelCrop: () => void; rotate: (degrees: number) => void; rotation: number; setRotation: (value: number) => void; flipX: () => void; flipY: () => void; output: { width: number; height: number }; setOutput: (value: { width: number; height: number }) => void; addObject: (kind: EditorObject["kind"], extra?: Partial<EditorObject>) => void; updateObject: (id: number, patch: Partial<EditorObject>) => void; textValue: string; setTextValue: (value: string) => void; textColor: string; setTextColor: (value: string) => void; brushColor: string; setBrushColor: (value: string) => void; brushSize: number; setBrushSize: (value: number) => void; backgroundRemoval: () => void; status: string; reset: () => void; download: () => void; format: Format; setFormat: (value: Format) => void; quality: number; setQuality: (value: number) => void; objects: EditorObject[]; selectedObject: number | null; setSelectedObject: (value: number | null) => void; removeObject: () => void; iconForTool: Map<Tool, typeof Crop> };

function Panel(props: PanelProps) {
  const { tool, adjustments, setAdjustments } = props;
  const setAdjustment = (key: keyof Adjustments, value: number) => setAdjustments({ ...adjustments, [key]: value });
  const slider = (key: keyof Adjustments, label: string, min = -100, max = 100) => <label className={styles.slider} key={key}><span>{label}<output>{adjustments[key] > 0 ? "+" : ""}{adjustments[key]}</output></span><input type="range" min={min} max={max} value={adjustments[key]} onChange={(e) => setAdjustment(key, Number(e.target.value))} /></label>;
  return <div className={styles.panel}><div className={styles.panelTitle}>{(() => { const Icon = props.iconForTool.get(tool) || SlidersHorizontal; return <Icon size={22} />; })()}<h2>{tool === "adjust" ? "Adjust" : toolGroups.flatMap((group) => group.items).find((item) => item.id === tool)?.label}</h2></div>
    {tool === "adjust" && <><div className={styles.twoButtons}><button onClick={() => setAdjustments({ ...adjustments, brightness: 10, contrast: 12, saturation: 18 })}><Wand2 size={16} />Auto Enhance</button><button onClick={props.reset}><RotateCcw size={16} />Reset All</button></div>{slider("brightness", "Brightness")}{slider("contrast", "Contrast")}{slider("saturation", "Saturation")}{slider("exposure", "Exposure")}{slider("highlights", "Highlights")}{slider("shadows", "Shadows")}{slider("temperature", "Temperature")}{slider("tint", "Tint")}</>}
    {tool === "crop" && <><h3>Aspect Ratio</h3><div className={styles.grid}>{(["free", "custom", "1:1", "16:9", "4:3", "3:4", "9:16"] as const).map((value) => <button className={props.aspect === value ? styles.selected : ""} key={value} onClick={() => props.setAspect(value)}>{value === "free" ? "Free" : value === "custom" ? "Custom" : value}</button>)}</div>{props.aspect === "custom" && <div className={styles.twoFields}><label>W<input type="number" min="1" value={props.customRatio.width} onChange={(e) => props.setCustomRatio({ ...props.customRatio, width: Number(e.target.value) })} /></label><label>H<input type="number" min="1" value={props.customRatio.height} onChange={(e) => props.setCustomRatio({ ...props.customRatio, height: Number(e.target.value) })} /></label></div>}<div className={styles.twoButtons}><button onClick={() => props.rotate(-90)}><RotateCcw size={16} />−90°</button><button onClick={() => props.rotate(90)}><RotateCw size={16} />+90°</button></div><div className={styles.twoButtons}><button onClick={props.applyCrop}><Crop size={17} />Apply Crop</button><button onClick={props.cancelCrop}>Cancel</button></div></>}
    {tool === "resize" && <><label>Width (px)<input type="number" value={props.output.width} min={1} onChange={(e) => props.setOutput({ ...props.output, width: Math.max(1, Number(e.target.value)) })} /></label><label>Height (px)<input type="number" value={props.output.height} min={1} onChange={(e) => props.setOutput({ ...props.output, height: Math.max(1, Number(e.target.value)) })} /></label><div className={styles.grid}>{[[1280, 720], [1920, 1080], [1080, 1080], [1080, 1350]].map(([w, h]) => <button key={`${w}-${h}`} onClick={() => props.setOutput({ width: w, height: h })}>{w} × {h}</button>)}</div></>}
    {tool === "flip" && <><div className={styles.twoButtons}><button onClick={props.flipX}><ArrowLeftRight size={16} />Horizontal</button><button onClick={props.flipY}><ArrowDownUp size={16} />Vertical</button></div><label className={styles.slider}>Rotation<output>{props.rotation}°</output><input type="range" min="0" max="360" value={props.rotation} onChange={(e) => props.setRotation(Number(e.target.value))} /></label><label>Degrees<input type="number" min="0" max="360" value={props.rotation} onChange={(e) => props.setRotation(Math.max(0, Math.min(360, Number(e.target.value))))} /></label></>}
    {tool === "filters" && <><label className={styles.slider}>Filter intensity<output>{props.filterIntensity}%</output><input type="range" min="0" max="100" value={props.filterIntensity} onChange={(e) => props.setFilterIntensity(Number(e.target.value))} /></label><div className={styles.filterGrid}>{filters.map((filter) => <button className={props.selectedFilter === filter.value ? styles.selected : ""} key={filter.value} onClick={() => props.setSelectedFilter(filter.value)}><span style={{ filter: filter.value === "none" ? undefined : filter.value, backgroundImage: `url(${sourceForPreview()})` }} />{filter.name}</button>)}</div></>}
    {tool === "effects" && <>{slider("blur", "Blur", 0, 40)}{slider("sharpen", "Sharpen", 0, 100)}{slider("vignette", "Vignette", 0, 100)}<div className={styles.grid}><button onClick={() => setAdjustment("saturation", -100)}>Grayscale</button><button onClick={() => props.setSelectedFilter("sepia(.85)")}>Sepia</button></div></>}
    {tool === "text" && <><label>Text<input value={props.textValue} onChange={(e) => props.setTextValue(e.target.value)} /></label><label>Color<input type="color" value={props.textColor} onChange={(e) => props.setTextColor(e.target.value)} /></label><button className={styles.primaryWide} onClick={() => props.addObject("text", { text: props.textValue, color: props.textColor })}><Type size={16} />Add Text</button></>}
    {tool === "draw" && <><label>Brush color<input type="color" value={props.brushColor} onChange={(e) => props.setBrushColor(e.target.value)} /></label>{sliderValue("Brush size", props.brushSize, 1, 40, props.setBrushSize)}<p className={styles.hint}>Draw directly on the canvas with your pointer or finger.</p></>}
    {tool === "shapes" && <div className={styles.grid}><button onClick={() => props.addObject("shape", { shape: "rect" })}><Square size={18} />Rectangle</button><button onClick={() => props.addObject("shape", { shape: "circle" })}>● Circle</button><button onClick={() => props.addObject("shape", { shape: "star" })}>★ Star</button></div>}
    {tool === "stickers" && <div className={styles.grid}>{["✨", "❤️", "⭐", "🔥", "🎉", "👍"].map((emoji) => <button key={emoji} onClick={() => props.addObject("sticker", { emoji })}>{emoji}</button>)}</div>}
    {tool === "frames" && <><button className={styles.primaryWide} onClick={() => props.addObject("shape", { shape: "rect", scale: 4, color: "#078c91", opacity: .18 })}><Frame size={16} />Add Teal Frame</button><p className={styles.hint}>Frames are editable overlays and remain part of the local export.</p></>}
    {tool === "watermark" && <><label>Watermark<input value={props.textValue} onChange={(e) => props.setTextValue(e.target.value)} /></label><button className={styles.primaryWide} onClick={() => props.addObject("watermark", { text: props.textValue })}><ImageIcon size={16} />Add Watermark</button></>}
    {tool === "background" && <><p className={styles.hint}>Background removal uses ZipDrop’s existing secure service; all other edits stay local.</p><button className={styles.primaryWide} onClick={props.backgroundRemoval}><Wand2 size={16} />Remove Background</button></>}
    {props.objects.length > 0 && <div className={styles.objectList}><h3>Added objects</h3>{props.objects.map((object) => <div key={object.id}><button className={props.selectedObject === object.id ? styles.selected : ""} onClick={() => props.setSelectedObject(object.id)}>{object.text || object.emoji || object.shape}<Trash2 size={14} onClick={(e) => { e.stopPropagation(); props.setSelectedObject(object.id); props.removeObject(); }} /></button>{props.selectedObject === object.id && <><label className={styles.slider}>Move X<input type="range" min="0" max="1" step=".01" value={object.x} onChange={(e) => props.updateObject(object.id, { x: Number(e.target.value) })} /></label><label className={styles.slider}>Move Y<input type="range" min="0" max="1" step=".01" value={object.y} onChange={(e) => props.updateObject(object.id, { y: Number(e.target.value) })} /></label><label className={styles.slider}>Scale<input type="range" min=".2" max="4" step=".05" value={object.scale} onChange={(e) => props.updateObject(object.id, { scale: Number(e.target.value) })} /></label><label className={styles.slider}>Rotate<input type="range" min="-180" max="180" value={object.rotate} onChange={(e) => props.updateObject(object.id, { rotate: Number(e.target.value) })} /></label></>}</div>)}</div>}
    <div className={styles.export}><button className={styles.download} onClick={props.download}><Download size={17} />Download Image<ChevronDown size={16} /></button><div className={styles.twoFields}><label>Format<select value={props.format} onChange={(e) => props.setFormat(e.target.value as Format)}><option value="jpeg">JPEG</option><option value="png">PNG</option><option value="webp">WEBP</option></select></label><label>Quality<select value={props.quality} onChange={(e) => props.setQuality(Number(e.target.value))}><option value="1">100%</option><option value=".9">90%</option><option value=".75">75%</option><option value=".6">60%</option></select></label></div></div>{props.status && <p className={styles.error}>{props.status}</p>}
  </div>;
}

function sliderValue(label: string, value: number, min: number, max: number, onChange: (value: number) => void) { return <label className={styles.slider}><span>{label}<output>{value}</output></span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>; }

function sourceForPreview(): string {
  if (typeof document === "undefined") return "";
  const canvas = document.querySelector("canvas") as HTMLCanvasElement | null;
  return canvas?.toDataURL("image/jpeg", .75) || "";
}
