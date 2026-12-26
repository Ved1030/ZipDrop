"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import {
  ArrowDownUp, ArrowLeftRight, ChevronDown, Crop, Download, Expand, FlipHorizontal2, Frame,
  Image as ImageIcon, Maximize2, Minus, Palette, Pencil, Plus, Redo2, RotateCcw, RotateCw,
  ArrowLeft, FolderOpen, MoreHorizontal, X, Shapes, SlidersHorizontal, Sparkles, Square, Sticker, Trash2, Type, Undo2, Upload, Wand2,
} from "lucide-react";
import { removeBackground } from "@/utils/api";
import styles from "./image-editor.module.css";
import type { TeethStroke } from "@/lib/image/teethWhitening";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import LocalDrafts from '@/components/LocalDrafts';
import {forkSession,isSessionActiveElsewhere,isSessionId,newSessionId,readSession,saveChangedDraft,sessionInput,publishDraftUrl,useActiveEditingSession} from '@/lib/editing-sessions';

type Tool = "adjust" | "crop" | "resize" | "flip" | "filters" | "effects" | "teeth" | "text" | "draw" | "shapes" | "stickers" | "frames" | "watermark" | "background";
type Format = "png" | "jpeg" | "webp";
type Point = { x: number; y: number };
type Adjustments = { brightness: number; contrast: number; saturation: number; exposure: number; highlights: number; shadows: number; temperature: number; tint: number; blur: number; sharpen: number; vignette: number };
type EditorObject = { id: number; kind: "text" | "shape" | "sticker" | "watermark" | "draw"; x: number; y: number; scale: number; rotate: number; text?: string; color?: string; shape?: "rect" | "circle" | "star"; emoji?: string; opacity: number; points?: Point[]; size?: number; fontFamily?: string; fontSize?: number; bold?: boolean; italic?: boolean; align?: CanvasTextAlign };
type DrawPath = { points: Point[]; color: string; size: number };
type Aspect = "free" | "custom" | "1:1" | "16:9" | "4:3" | "3:4" | "9:16";
type Snapshot = { adjustments: Adjustments; rotation: number; flipX: boolean; flipY: boolean; crop: { x: number; y: number; width: number; height: number }; output: { width: number; height: number }; objects: EditorObject[]; drawPaths: DrawPath[]; teethStrokes: TeethStroke[]; teethIntensity?: number; teethSoftness?: number; selectedFilter: string; filterIntensity: number; sourceMode: "original" | "removed" };

const initialAdjustments: Adjustments = { brightness: 0, contrast: 0, saturation: 0, exposure: 0, highlights: 0, shadows: 0, temperature: 0, tint: 0, blur: 0, sharpen: 0, vignette: 0 };
const toolGroups: Array<{ title: string; items: Array<{ id: Tool; label: string; icon: typeof Crop }> }> = [
  { title: "Basics", items: [{ id: "crop", label: "Crop & Rotate", icon: Crop }, { id: "resize", label: "Resize", icon: Expand }, { id: "flip", label: "Flip", icon: FlipHorizontal2 }] },
  { title: "Enhance", items: [{ id: "adjust", label: "Adjust", icon: SlidersHorizontal }, { id: "filters", label: "Filters", icon: Palette }, { id: "effects", label: "Effects", icon: Sparkles }, { id: "teeth", label: "Teeth Whitener", icon: Sparkles }] },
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
type ImageDraft = {snapshot:Snapshot; removed?:Blob; format?:Format; quality?:number};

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
  const teethBaseRef = useRef<{ canvas: HTMLCanvasElement; image: HTMLImageElement; key: string } | null>(null);
  const [paintTeethWhitening, setPaintTeethWhitening] = useState<typeof import("@/lib/image/teethWhitening").paintTeethWhitening | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef<Point[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [mobile, setMobile] = useState(false);
  const [mobileInformation, setMobileInformation] = useState(false);
  const mobileWorkspace = mobile && !mobileInformation;
  const [mobileSheet, setMobileSheet] = useState<"tool" | "more" | "export" | null>(null);
  const mobileRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(media.matches);
    update(); setMobileInformation(window.location.hash === "#image-editor-information"); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!mobileWorkspace) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const resize = () => mobileRoot.current?.style.setProperty("--image-viewport", (window.visualViewport?.height || window.innerHeight) + "px");
    const dismiss = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileSheet(null); };
    resize(); window.visualViewport?.addEventListener("resize", resize); window.addEventListener("keydown", dismiss);
    return () => { document.body.style.overflow = previous; window.visualViewport?.removeEventListener("resize", resize); window.removeEventListener("keydown", dismiss); };
  }, [mobileWorkspace]);
  const [tool, setTool] = useState<Tool>("adjust");
  const [adjustments, setAdjustments] = useState<Adjustments>(initialAdjustments);
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 1, height: 1 });
  const [output, setOutput] = useState({ width: 1200, height: 900 });
  const [objects, setObjects] = useState<EditorObject[]>([]);
  const [drawPaths, setDrawPaths] = useState<DrawPath[]>([]);
  const [teethStrokes, setTeethStrokes] = useState<TeethStroke[]>([]);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [zoom, setZoom] = useState(100);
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
  const [objectAction, setObjectAction] = useState<{ type: "move" | "resize" | "rotate"; id: number; start: Point; base: EditorObject; baseObjects: EditorObject[] } | null>(null);
  const [sourceMode, setSourceMode] = useState<"original" | "removed">("original");
  const backgroundSourceRef = useRef<{ original?: { file: File; url: string; image: HTMLImageElement }; removed?: { file: File; url: string; image: HTMLImageElement } }>({});
  const sourceUrlsRef = useRef<string[]>([]);
  const sessionRef=useRef(''), booted=useRef(false);
  const flushCurrent=useRef<(()=>Promise<boolean>)|null>(null), saveVersion=useRef(0);
  const savedSignature=useRef(''), draftId=useRef(''), pendingDraft=useRef(false), sourceCode=useRef<string|undefined>(undefined);
  const [sessionId,setSessionId]=useState(''),[sessionReady,setSessionReady]=useState(false);
  useActiveEditingSession(sessionId);
  const [draftStatus,setDraftStatus]=useState('');
  const [watermarkFont, setWatermarkFont] = useState("Space Grotesk");
  const [watermarkSize, setWatermarkSize] = useState(22);
  const [watermarkBold, setWatermarkBold] = useState(true);
  const [watermarkItalic, setWatermarkItalic] = useState(false);
  const [teethIntensity, setTeethIntensity] = useState(40);
  const [teethSoftness, setTeethSoftness] = useState(60);
  const [teethBrushSize, setTeethBrushSize] = useState(48);
  const [teethMode, setTeethMode] = useState<"brush" | "erase">("brush");
  const teethDrawingRef = useRef<Point[]>([]);
  const [teethActive, setTeethActive] = useState<TeethStroke | null>(null);
  const [teethCursor, setTeethCursor] = useState<Point | null>(null);
  const teethFrame = useRef<number | null>(null);
  useEffect(() => () => {
    if (teethFrame.current !== null) {
      cancelAnimationFrame(teethFrame.current);
      teethFrame.current = null;
    }
  }, [tool]);
  useEffect(() => {
    if (paintTeethWhitening || (tool !== "teeth" && !teethStrokes.length && !teethActive)) return;
    let cancelled = false;
    import("@/lib/image/teethWhitening").then(
      module => { if (!cancelled) setPaintTeethWhitening(() => module.paintTeethWhitening); },
      () => { if (!cancelled) setStatus("Could not load Teeth Whitener. Please try opening it again."); },
    );
    return () => { cancelled = true; };
  }, [tool, teethStrokes.length, teethActive, paintTeethWhitening]);

  const snapshot = useCallback((): Snapshot => snapshotFor({ adjustments, rotation, flipX, flipY, crop, output, objects, drawPaths, teethStrokes, teethIntensity, teethSoftness, selectedFilter, filterIntensity, sourceMode }), [adjustments, rotation, flipX, flipY, crop, output, objects, drawPaths, teethStrokes, teethIntensity, teethSoftness, selectedFilter, filterIntensity, sourceMode]);
  const restoreSource = useCallback((mode: "original" | "removed") => {
    const source = backgroundSourceRef.current[mode];
    if (!source) return;
    imageRef.current = source.image;
    setFile(source.file);
    setOutput({ width: source.image.naturalWidth, height: source.image.naturalHeight });
    setSourceMode(mode);
  }, []);
  const commit = useCallback((next: Partial<Snapshot>) => { if (JSON.stringify({ ...snapshot(), ...next }) === JSON.stringify(snapshot())) return; setHistory((items) => [...items.slice(-99), snapshot()]); setFuture([]); if (next.adjustments) setAdjustments(next.adjustments); if (typeof next.rotation === "number") setRotation(next.rotation); if (typeof next.flipX === "boolean") setFlipX(next.flipX); if (typeof next.flipY === "boolean") setFlipY(next.flipY); if (next.crop) { setCrop(next.crop); setCropDraft(next.crop); } if (next.output) setOutput(next.output); if (next.objects) setObjects(next.objects); if (next.drawPaths) setDrawPaths(next.drawPaths); if (next.teethStrokes) setTeethStrokes(next.teethStrokes); if (next.selectedFilter !== undefined) setSelectedFilter(next.selectedFilter); if (typeof next.filterIntensity === "number") setFilterIntensity(next.filterIntensity); if (next.sourceMode && next.sourceMode !== sourceMode) restoreSource(next.sourceMode); }, [restoreSource, snapshot, sourceMode]);
  const restore = useCallback((s: Snapshot) => { if (s.sourceMode !== sourceMode) restoreSource(s.sourceMode); setAdjustments(s.adjustments); setRotation(s.rotation); setFlipX(s.flipX); setFlipY(s.flipY); setCrop(s.crop); setCropDraft(s.crop); setOutput(s.output); setObjects(s.objects); setDrawPaths(s.drawPaths || []); setTeethStrokes(s.teethStrokes || []); setTeethIntensity(s.teethIntensity ?? 40); setTeethSoftness(s.teethSoftness ?? 60); setTeethActive(null); teethDrawingRef.current = []; setSelectedFilter(s.selectedFilter || "none"); setFilterIntensity(s.filterIntensity ?? 100); setSourceMode(s.sourceMode); }, [restoreSource, sourceMode]);

  const loadFile = useCallback((nextFile: File, resume?:{id:string;draft?:ImageDraft;existing?:boolean;code?:string}) => {
    if (!nextFile.type.startsWith("image/")) { setStatus("Please choose a PNG, JPEG, WEBP, GIF or SVG image."); return; }
    const url=URL.createObjectURL(nextFile);sourceUrlsRef.current.push(url);const img=new Image();
    img.onload=()=>{void (async()=>{
      if(!resume && flushCurrent.current && !await flushCurrent.current() &&
        !window.confirm('The current draft could not be saved locally. Open another image anyway?')){
        URL.revokeObjectURL(url);return;
      }
      const id=resume?.id||newSessionId();sessionRef.current=id;setSessionId(id);setSessionReady(false);
      savedSignature.current='';draftId.current=id;pendingDraft.current=false;sourceCode.current=resume?.code;
      flushCurrent.current=null;
      if(!resume){const address=new URL(location.href);['fileUrl','filename','code','session'].forEach(k=>address.searchParams.delete(k));window.history.replaceState(window.history.state,'',address);}
      imageRef.current=img;setFile(nextFile);backgroundSourceRef.current={original:{file:nextFile,url,image:img}};
      setSourceMode('original');setOutput({width:img.naturalWidth,height:img.naturalHeight});setCrop({x:0,y:0,width:1,height:1});setCropDraft({x:0,y:0,width:1,height:1});
      setAdjustments(initialAdjustments);setRotation(0);setFlipX(false);setFlipY(false);setObjects([]);setDrawPaths([]);setTeethStrokes([]);setSelectedFilter('none');setFilterIntensity(100);setTeethActive(null);setTeethCursor(null);teethDrawingRef.current=[];setFit(true);setZoom(100);setPan({x:0,y:0});setHistory([]);setFuture([]);setStatus('');
      const draft=resume?.draft;
      if(draft?.snapshot){
        const s=draft.snapshot;
        if(draft.format&&['png','jpeg','webp'].includes(draft.format))setFormat(draft.format);
        if(typeof draft.quality==='number')setQuality(draft.quality);
        if(draft.removed){try{const removed=new File([draft.removed],nextFile.name.replace(/\.[^.]+$/,'')+'.png',{type:'image/png'});const removedUrl=URL.createObjectURL(removed);sourceUrlsRef.current.push(removedUrl);const decoded=new Image();decoded.src=removedUrl;await decoded.decode();backgroundSourceRef.current.removed={file:removed,url:removedUrl,image:decoded};if(s.sourceMode==='removed'){imageRef.current=decoded;setFile(removed);}}catch{setStatus('A saved image asset could not be restored.');return;}}
        setAdjustments(s.adjustments);setRotation(s.rotation);setFlipX(s.flipX);setFlipY(s.flipY);setCrop(s.crop);setCropDraft(s.crop);setOutput(s.output);setObjects(s.objects||[]);setDrawPaths(s.drawPaths||[]);setTeethStrokes(s.teethStrokes||[]);setTeethIntensity(s.teethIntensity??40);setTeethSoftness(s.teethSoftness??60);setSelectedFilter(s.selectedFilter||'none');setFilterIntensity(s.filterIntensity??100);setSourceMode(s.sourceMode);
      }
      setDraftStatus(resume?.existing?'Saved locally':'');setSessionReady(true);
    })();};
    img.onerror=()=>setStatus('This image could not be decoded. It may be corrupted.');img.src=url;
  }, []);
  useEffect(() => () => { sourceUrlsRef.current.forEach((url) => URL.revokeObjectURL(url)); }, []);
  useEffect(() => {
    const requestedTool = new URLSearchParams(window.location.search).get("tool") as Tool | null;
    const pathTool: Tool | null = pathname.endsWith("/crop") ? "crop" : pathname.endsWith("/resize") ? "resize" : pathname.endsWith("/teeth-whitening") ? "teeth" : pathname.endsWith("/add-text") ? "text" : null;
    const nextTool = requestedTool || pathTool;
    if (nextTool && toolGroups.some((group) => group.items.some((item) => item.id === nextTool))) setTool(nextTool);
  }, [pathname]);
  useEffect(() => {
    if(booted.current)return;
    booted.current=true;
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get("fileUrl");
    const filename = params.get("filename");
    const requested=params.get('session');
    let id=isSessionId(requested)?requested:newSessionId();
    if(id!==requested){const address=new URL(location.href);address.searchParams.delete('session');window.history.replaceState(window.history.state,'',address);}
    sessionRef.current=id;
    const extension = (filename||'').split(".").pop()?.toLowerCase() || "";
    const extensionMime: Record<string, string> = {
      apng: "image/apng", avif: "image/avif", bmp: "image/bmp", gif: "image/gif", heic: "image/heic",
      heif: "image/heif", ico: "image/x-icon", jfif: "image/jpeg", jpe: "image/jpeg", jpeg: "image/jpeg",
      jpg: "image/jpeg", jxl: "image/jxl", png: "image/png", svg: "image/svg+xml", tif: "image/tiff",
      tiff: "image/tiff", webp: "image/webp",
    };

    (async () => {
      try {
        if(await isSessionActiveElsewhere(id)){
          const copy=await forkSession(id);
          if(copy){id=copy.id;sessionRef.current=id;}
        }
        setSessionId(id);
        const saved=await readSession<ImageDraft>(id).catch(()=>null);
        if(saved?.source){loadFile(new File([saved.source],saved.filename,{type:saved.mime}),{id,draft:saved.draft,existing:true});return;}
        if(!fileUrl&&isSessionId(requested)){setStatus('This local draft is unavailable or has expired. Open an image to start a new session.');return;}
        if(!fileUrl||!filename)return;
        setStatus("Opening image…");
        const response = await fetch(fileUrl, { credentials: "omit" });
        if (!response.ok) throw new Error(`Unable to fetch the received image (${response.status}).`);
        const blob = await response.blob();
        const type = blob.type.startsWith("image/") ? blob.type : extensionMime[extension] || blob.type;
        if (!type.startsWith("image/")) throw new Error("This received file is not a supported image.");
        loadFile(new File([blob], filename, { type }),{id,code:params.get('code')||undefined});
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Unable to open the received image.");
      }
    })();
  }, [loadFile]);

  useEffect(()=>{
    if(!sessionReady||!sessionRef.current||!file)return;
    const id=sessionRef.current;
    const draft:ImageDraft={snapshot:snapshot(),format,quality,...(backgroundSourceRef.current.removed?{removed:backgroundSourceRef.current.removed.file}:{})};
    const s=draft.snapshot;
    const signature=JSON.stringify({...s,teethIntensity:s.teethStrokes.length?s.teethIntensity:undefined,
      teethSoftness:s.teethStrokes.length?s.teethSoftness:undefined,filterIntensity:s.selectedFilter==='none'?undefined:s.filterIntensity});
    if(!savedSignature.current){savedSignature.current=signature;return;}
    if(signature===savedSignature.current){pendingDraft.current=false;flushCurrent.current=null;return;}
    const source=backgroundSourceRef.current.original?.file||file;
    const version=++saveVersion.current;
    pendingDraft.current=true;
    const persist=async()=>{try{
      await saveChangedDraft(sessionInput(id,'image',source.name,source.type,source,sourceCode.current),draft);
      if(draftId.current===id){publishDraftUrl(id);savedSignature.current=signature;if(version===saveVersion.current)pendingDraft.current=false;}
      return true;
    }catch{return false;}};
    flushCurrent.current=persist;
    setDraftStatus('Unsaved changes');
    const save=()=>{setDraftStatus('Saving locally...');void persist().then(ok=>{if(version===saveVersion.current)setDraftStatus(ok?'Saved locally':'Unable to save locally');});};
    const timer=window.setTimeout(save,900);
    const hidden=()=>{if(document.visibilityState==='hidden'){window.clearTimeout(timer);save();}};
    const leave=()=>{window.clearTimeout(timer);save();};
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',leave);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',leave);};
  },[snapshot,sessionReady,file,format,quality]);
  useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(pendingDraft.current){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);

  const draw = useCallback((forceEdits = false) => {
    const canvas = canvasRef.current; const image = imageRef.current; if (!canvas || !image) return;
    const previewCrop = tool === "crop" ? { x: 0, y: 0, width: 1, height: 1 } : crop;
    const targetW = Math.max(1, Math.round(output.width * previewCrop.width)); const targetH = Math.max(1, Math.round(output.height * previewCrop.height)); if (canvas.width !== targetW || canvas.height !== targetH) { canvas.width = targetW; canvas.height = targetH; }
    const ctx = canvas.getContext("2d"); if (!ctx) return; ctx.clearRect(0, 0, targetW, targetH); ctx.save();
    const baseKey = tool === "teeth" ? JSON.stringify([targetW, targetH, previewCrop, rotation, flipX, flipY, adjustments, selectedFilter, filterIntensity, compare && !forceEdits]) : "";
    const cached = teethBaseRef.current;
    if (baseKey && cached?.image === image && cached.key === baseKey) {
      ctx.drawImage(cached.canvas, 0, 0);
      ctx.restore();
    } else {
    ctx.translate(targetW / 2, targetH / 2); ctx.rotate((rotation * Math.PI) / 180); ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    const sourceX = image.naturalWidth * previewCrop.x; const sourceY = image.naturalHeight * previewCrop.y; const sourceW = image.naturalWidth * previewCrop.width; const sourceH = image.naturalHeight * previewCrop.height;
    const brightness = 100 + adjustments.brightness + adjustments.exposure * 0.7 + adjustments.highlights * 0.25 + adjustments.shadows * 0.25; const contrast = 100 + adjustments.contrast + adjustments.sharpen * 0.2; const saturation = 100 + adjustments.saturation;
    const temperature = adjustments.temperature * 0.12; const tint = Math.abs(adjustments.tint) / 500;
    const filterValue = compare && !forceEdits ? "none" : filters.find((f) => f.value === selectedFilter)?.value || "none";
    const intensity = filterIntensity / 100;
    ctx.filter = `${filterValue === "none" ? "" : filterValue.replace(/([0-9.]+)/g, (value) => String(Number(value) * intensity))} brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) hue-rotate(${temperature}deg) sepia(${tint}) blur(${adjustments.blur / 10}px)`;
    const rotated = Math.abs(rotation % 180) === 90; const drawW = rotated ? targetH : targetW; const drawH = rotated ? targetW : targetH; ctx.drawImage(image, sourceX, sourceY, sourceW, sourceH, -drawW / 2, -drawH / 2, drawW, drawH); ctx.restore();
    if (adjustments.vignette) { const gradient = ctx.createRadialGradient(targetW / 2, targetH / 2, Math.min(targetW, targetH) * .2, targetW / 2, targetH / 2, Math.max(targetW, targetH) * .7); gradient.addColorStop(0, "transparent"); gradient.addColorStop(1, `rgba(0,0,0,${adjustments.vignette / 200})`); ctx.fillStyle = gradient; ctx.fillRect(0, 0, targetW, targetH); }
    if (baseKey) {
      const base = cached?.canvas ?? document.createElement("canvas");
      base.width = targetW; base.height = targetH;
      base.getContext("2d")?.drawImage(canvas, 0, 0);
      teethBaseRef.current = { canvas: base, image, key: baseKey };
    } else if (teethBaseRef.current) {
      teethBaseRef.current.canvas.width = teethBaseRef.current.canvas.height = 0;
      teethBaseRef.current = null;
    }
    }
    if (!compare || forceEdits) {
      const strokes = [...teethStrokes, ...(teethActive ? [teethActive] : [])].map(stroke =>
        stroke.pending ? { ...stroke, intensity: teethIntensity, softness: teethSoftness } : stroke);
      if (strokes.length) paintTeethWhitening?.(ctx, targetW, targetH, strokes);
    }
    drawPaths.forEach((path) => { if (path.points.length < 2) return; ctx.save(); ctx.strokeStyle = path.color; ctx.lineWidth = path.size; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); path.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.stroke(); ctx.restore(); });
    objects.forEach((object) => { ctx.save(); ctx.translate(object.x * targetW, object.y * targetH); ctx.rotate((object.rotate * Math.PI) / 180); ctx.globalAlpha = object.opacity; ctx.scale(object.scale, object.scale); if (object.kind === "draw") { const points = object.points || []; if (points.length > 1) { ctx.strokeStyle = object.color || "#078c91"; ctx.lineWidth = object.size || 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.stroke(); } } else if (object.kind === "text" || object.kind === "watermark") { ctx.fillStyle = object.color || "#078c91"; ctx.font = `${object.italic ? "italic " : ""}${object.bold ? "700" : "600"} ${object.fontSize || (object.kind === "watermark" ? 22 : 42)}px ${object.fontFamily || "Space Grotesk"}`; ctx.textAlign = object.align || "center"; ctx.fillText(object.text || "", 0, 0); } else if (object.kind === "sticker") { ctx.font = "56px sans-serif"; ctx.textAlign = "center"; ctx.fillText(object.emoji || "✨", 0, 0); } else { ctx.fillStyle = object.color || "#078c91"; if (object.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill(); } else if (object.shape === "star") { ctx.font = "90px sans-serif"; ctx.textAlign = "center"; ctx.fillText("★", 0, 30); } else ctx.fillRect(-60, -40, 120, 80); } ctx.restore(); });
  }, [adjustments, compare, crop, drawPaths, filterIntensity, flipX, flipY, objects, output, rotation, selectedFilter, teethStrokes, teethActive, teethIntensity, teethSoftness, tool, paintTeethWhitening]);
  useEffect(() => { draw(); }, [draw]);
  useEffect(() => { const onResize = () => { if (fit) setPan({ x: 0, y: 0 }); }; window.addEventListener("resize", onResize); return () => window.removeEventListener("resize", onResize); }, [fit]);

  const undo = () => { const previous = history.at(-1); if (!previous) return; setFuture((items) => [snapshot(), ...items]); setHistory((items) => items.slice(0, -1)); restore(previous); };
  const redo = () => { const next = future[0]; if (!next) return; setHistory((items) => [...items, snapshot()]); setFuture((items) => items.slice(1)); restore(next); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!file || !(event.ctrlKey || event.metaKey) || event.altKey ||
          target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase();
      if (key === "z" || key === "y") {
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const reset = () => { setTeethSoftness(60); commit({ adjustments: initialAdjustments, rotation: 0, flipX: false, flipY: false, crop: { x: 0, y: 0, width: 1, height: 1 }, output: imageRef.current ? { width: imageRef.current.naturalWidth, height: imageRef.current.naturalHeight } : output, objects: [], drawPaths: [], teethStrokes: [], selectedFilter: "none", filterIntensity: 100 }); };
  const backToOriginal = () => { if (!imageRef.current) return; commit({ adjustments: initialAdjustments, rotation: 0, flipX: false, flipY: false, crop: { x: 0, y: 0, width: 1, height: 1 }, output: backgroundSourceRef.current.original ? { width: backgroundSourceRef.current.original.image.naturalWidth, height: backgroundSourceRef.current.original.image.naturalHeight } : { width: imageRef.current.naturalWidth, height: imageRef.current.naturalHeight }, objects: [], drawPaths: [], teethStrokes: [], selectedFilter: "none", filterIntensity: 100, sourceMode: "original" }); if (backgroundSourceRef.current.original) restoreSource("original"); setSourceMode("original"); setPan({ x: 0, y: 0 }); };
  const applyCrop = () => { let next = { ...cropDraft }; if (aspect !== "free" && aspect !== "custom") { const [w, h] = aspect.split(":").map(Number); const ratio = w / h; const current = next.width / next.height; if (current > ratio) { const width = next.height * ratio; next = { ...next, x: next.x + (next.width - width) / 2, width }; } else { const height = next.width / ratio; next = { ...next, y: next.y + (next.height - height) / 2, height }; } } if (aspect === "custom") { const ratio = customRatio.width / Math.max(1, customRatio.height); const current = next.width / next.height; if (current > ratio) { const width = next.height * ratio; next = { ...next, x: next.x + (next.width - width) / 2, width }; } else { const height = next.width / ratio; next = { ...next, y: next.y + (next.height - height) / 2, height }; } } commit({ crop: next }); setTool("adjust"); };
  const cancelCrop = () => { setCropDraft(crop); setTool("adjust"); };
  const addObject = (kind: EditorObject["kind"], extra: Partial<EditorObject> = {}) => commit({ objects: [...objects, { id: Date.now(), kind, x: .5, y: .5, scale: 1, rotate: 0, opacity: kind === "watermark" ? .45 : 1, text: textValue, color: textColor, shape: "rect", emoji: "✨", fontFamily: watermarkFont, fontSize: kind === "watermark" ? watermarkSize : 42, bold: kind === "watermark" ? watermarkBold : true, italic: kind === "watermark" ? watermarkItalic : false, align: "center", ...extra }] });
  const objectPoint = (event: { clientX: number; clientY: number }): Point => { const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return { x: 0, y: 0 }; return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }; };
  const objectBounds = (object: EditorObject) => { if (object.kind === "draw" && object.points?.length) { const xs = object.points.map((point) => point.x); const ys = object.points.map((point) => point.y); const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys); return { left: object.x + minX / Math.max(1, output.width), right: object.x + maxX / Math.max(1, output.width), top: object.y + minY / Math.max(1, output.height), bottom: object.y + maxY / Math.max(1, output.height) }; } const width = object.kind === "text" || object.kind === "watermark" ? Math.max(.08, (object.text || "").length * .018 * object.scale) : .16 * object.scale; const height = .12 * object.scale; return { left: object.x - width / 2, right: object.x + width / 2, top: object.y - height / 2, bottom: object.y + height / 2 }; };
  const hitObject = (point: Point) => [...objects].reverse().find((object) => { const bounds = objectBounds(object); return point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom; });
  const teethPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };
  const updateTeethPreview = () => {
    if (teethFrame.current !== null) return;
    teethFrame.current = requestAnimationFrame(() => {
      teethFrame.current = null;
      setTeethActive(old => old && teethDrawingRef.current.length ? { ...old, points: [...teethDrawingRef.current] } : old);
    });
  };
  const applyWhitening = () => {
    commit({ teethStrokes: teethStrokes.map(stroke => stroke.pending ? { ...stroke, intensity: teethIntensity, softness: teethSoftness, pending: false } : stroke) });
    setCompare(false);
  };
  const onCanvasPointer = (event: React.PointerEvent<HTMLCanvasElement>) => { event.stopPropagation(); if (tool === "teeth") { if (event.button !== 0 && event.pointerType !== "touch") return; event.preventDefault(); const point = teethPoint(event); teethDrawingRef.current = [point]; setTeethCursor(point); setCompare(false); setTeethActive({ points: [point], normalized: true, sizeFraction: teethBrushSize / Math.max(1, event.currentTarget.getBoundingClientRect().width), size: teethBrushSize, intensity: teethIntensity, softness: teethSoftness, erase: teethMode === "erase", pending: true }); event.currentTarget.setPointerCapture(event.pointerId); return; } if (tool === "draw") { const rect = event.currentTarget.getBoundingClientRect(); const point = { x: ((event.clientX - rect.left) / rect.width) * event.currentTarget.width, y: ((event.clientY - rect.top) / rect.height) * event.currentTarget.height }; drawingRef.current.push(point); event.currentTarget.setPointerCapture(event.pointerId); return; } if (tool === "crop") return; const point = objectPoint(event); const hit = hitObject(point); if (hit) { setSelectedObject(hit.id); setObjectAction({ type: "move", id: hit.id, start: point, base: hit, baseObjects: objects }); event.currentTarget.setPointerCapture(event.pointerId); } else { setSelectedObject(null); if (zoom > 100) { setPanning({ x: event.clientX - pan.x, y: event.clientY - pan.y }); event.currentTarget.setPointerCapture(event.pointerId); } } };
  const onCanvasMove = (event: React.PointerEvent<HTMLCanvasElement>) => { if (tool === "teeth") { const point = teethPoint(event); setTeethCursor(point); if (teethDrawingRef.current.length) { teethDrawingRef.current.push(point); updateTeethPreview(); } return; } if (tool === "draw" && drawingRef.current.length) { const rect = event.currentTarget.getBoundingClientRect(); const point = { x: ((event.clientX - rect.left) / rect.width) * event.currentTarget.width, y: ((event.clientY - rect.top) / rect.height) * event.currentTarget.height }; const ctx = event.currentTarget.getContext("2d"); if (!ctx) return; const prev = drawingRef.current.at(-1)!; ctx.strokeStyle = brushColor; ctx.lineWidth = brushSize; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(point.x, point.y); ctx.stroke(); drawingRef.current.push(point); return; } if (panning && !objectAction) { setPan({ x: event.clientX - panning.x, y: event.clientY - panning.y }); return; } if (!objectAction) return; const point = objectPoint(event); const dx = point.x - objectAction.start.x; const dy = point.y - objectAction.start.y; const next = objectAction.base; const updated = objectAction.type === "move" ? { ...next, x: Math.max(0, Math.min(1, next.x + dx)), y: Math.max(0, Math.min(1, next.y + dy)) } : objectAction.type === "resize" ? { ...next, scale: Math.max(.2, Math.min(6, next.scale * (1 + dx * 2))) } : { ...next, rotate: next.rotate + Math.atan2(point.y - next.y, point.x - next.x) * 180 / Math.PI - Math.atan2(objectAction.start.y - next.y, objectAction.start.x - next.x) * 180 / Math.PI }; setObjects(objectAction.baseObjects.map((object) => object.id === next.id ? updated : object)); };
  const endDrawing = () => { if (teethDrawingRef.current.length && teethActive) { const points = teethDrawingRef.current; teethDrawingRef.current = []; setTeethActive(null); if (teethFrame.current !== null) { cancelAnimationFrame(teethFrame.current); teethFrame.current = null; } commit({ teethStrokes: [...teethStrokes, { ...teethActive, points, intensity: teethIntensity, softness: teethSoftness }] }); return; } if (drawingRef.current.length) { const points = drawingRef.current; drawingRef.current = []; const before = snapshot(); setHistory((items) => [...items.slice(-29), before]); setFuture([]); setObjects((items) => [...items, { id: Date.now(), kind: "draw", x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, color: brushColor, size: brushSize, points }]); } else if (objectAction) { const before = snapshotFor({ adjustments, rotation, flipX, flipY, crop, output, objects: objectAction.baseObjects, drawPaths, teethStrokes, selectedFilter, filterIntensity, sourceMode }); setHistory((items) => [...items.slice(-29), before]); setFuture([]); setObjectAction(null); } else if (panning) setPanning(null); };
  // The pointer listeners intentionally follow the active drag callbacks.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!objectAction) return; const move = (event: PointerEvent) => onCanvasMove(event as unknown as React.PointerEvent<HTMLCanvasElement>); const up = () => endDrawing(); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up, { once: true }); return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); }; }, [objectAction]);
  const download = () => { const canvas = canvasRef.current; if (!canvas) return; draw(true); const mime = format === "png" ? "image/png" : `image/${format}`; const link = document.createElement("a"); link.download = `${file?.name.replace(/\.[^.]+$/, "") || "zipdrop-edit"}.${format === "jpeg" ? "jpg" : format}`; link.href = canvas.toDataURL(mime, format === "png" ? undefined : quality); link.click(); if (compare) draw(); };
  const backgroundRemoval = async () => { if (!file || !imageRef.current) return; setStatus("Removing background…"); try { const previous = snapshot(); const result = await removeBackground(file); const nextFile = new File([result.blob], file.name.replace(/\.[^.]+$/, "") + ".png", { type: "image/png" }); const url = URL.createObjectURL(nextFile); sourceUrlsRef.current.push(url); const img = new Image(); img.onload = () => { backgroundSourceRef.current = { ...backgroundSourceRef.current, removed: { file: nextFile, url, image: img } }; setHistory((items) => [...items.slice(-29), previous]); setFuture([]); imageRef.current = img; setFile(nextFile); setSourceMode("removed"); setOutput({ width: img.naturalWidth, height: img.naturalHeight }); setCrop({ x: 0, y: 0, width: 1, height: 1 }); setCropDraft({ x: 0, y: 0, width: 1, height: 1 }); setStatus("Background removed. You can continue editing locally."); }; img.onerror = () => setStatus("The processed image could not be decoded."); img.src = url; } catch (error) { setStatus(error instanceof Error ? error.message : "Background removal failed. The original image was kept."); } };
  const cropPoint = (event: { clientX: number; clientY: number }): Point => { const stage = canvasRef.current?.parentElement; const rect = stage?.getBoundingClientRect(); if (!rect) return { x: 0, y: 0 }; return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }; };
  const beginCrop = (event: React.PointerEvent<HTMLDivElement>) => { if (tool !== "crop") return; const point = cropPoint(event); setCropAction({ type: "draw", start: point, base: cropDraft }); event.currentTarget.setPointerCapture(event.pointerId); };
  const beginCropResize = (event: React.PointerEvent<HTMLSpanElement>, edge: string) => { event.stopPropagation(); const point = cropPoint(event); setCropAction({ type: "resize", edge, start: point, base: cropDraft }); event.currentTarget.setPointerCapture(event.pointerId); };
  const moveCrop = (event: React.PointerEvent<HTMLDivElement>) => { if (!cropAction) return; const point = cropPoint(event); if (cropAction.type === "draw") setCropDraft({ x: Math.min(cropAction.start.x, point.x), y: Math.min(cropAction.start.y, point.y), width: Math.abs(point.x - cropAction.start.x), height: Math.abs(point.y - cropAction.start.y) }); else if (cropAction.type === "move") setCropDraft({ ...cropAction.base, x: Math.max(0, Math.min(1 - cropAction.base.width, cropAction.base.x + point.x - cropAction.start.x)), y: Math.max(0, Math.min(1 - cropAction.base.height, cropAction.base.y + point.y - cropAction.start.y)) }); else { const base = cropAction.base; let left = base.x; let top = base.y; let right = base.x + base.width; let bottom = base.y + base.height; if (cropAction.edge?.includes("w")) left = Math.max(0, Math.min(right - .02, point.x)); if (cropAction.edge?.includes("e")) right = Math.min(1, Math.max(left + .02, point.x)); if (cropAction.edge?.includes("n")) top = Math.max(0, Math.min(bottom - .02, point.y)); if (cropAction.edge?.includes("s")) bottom = Math.min(1, Math.max(top + .02, point.y)); setCropDraft({ x: left, y: top, width: right - left, height: bottom - top }); } };
  const endCrop = () => { if (cropAction) { setCropAction(null); setCropDraft((value) => ({ ...value, width: Math.max(.02, value.width), height: Math.max(.02, value.height) })); } };
  const beginPan = (event: React.PointerEvent<HTMLDivElement>) => { if (fit || tool === "crop") return; setPanning({ x: event.clientX - pan.x, y: event.clientY - pan.y }); event.currentTarget.setPointerCapture(event.pointerId); };
  const movePan = (event: React.PointerEvent<HTMLDivElement>) => { if (panning) setPan({ x: event.clientX - panning.x, y: event.clientY - panning.y }); };
  const endPan = () => setPanning(null);
  const iconForTool = useMemo(() => new Map(toolGroups.flatMap((group) => group.items.map((item) => [item.id, item.icon]))), []);

  return <div ref={mobileRoot} className={mobileWorkspace ? styles.mobileRoot : undefined}><div className={styles.siteNav}><Navbar /></div><main className="zd-tool-shell"><div className="zd-tool-container">{mobile && mobileInformation && <button className={styles.primary} onClick={() => { setMobileInformation(false); window.history.replaceState(window.history.state, "", window.location.pathname); }}>Open editing workspace</button>}<div className={styles.publicHeader}><UnifiedToolHeader backHref={backHref} backLabel={backLabel} icon={<ImageIcon size={28} strokeWidth={2} />} title={pageTitle} description={pageDescription} relatedLinks={[{ href: "/image-tools/editor", label: "Image Editor" }, { href: "/image-tools/crop", label: "Image Cropper" }, { href: "/image-tools/resize", label: "Image Resizer" }]} /></div><div className={styles.editor}>
    <div className={styles.top}><div className={styles.title}><span className={styles.titleIcon}><ImageIcon size={25} /></span><div><h2>{pageTitle}</h2><p>{pageDescription}</p></div></div><div className={styles.links}><Link href="/image-tools/editor?tool=crop">Image Cropper</Link><Link href="/image-tools/editor?tool=resize">Image Resizer</Link><Link href="/image-tools">All Image Tools</Link></div></div>
    {!file && !mobileWorkspace && pathname !== "/image-tools/editor" ? <div className={styles.empty} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const dropped = e.dataTransfer.files[0]; if (dropped) loadFile(dropped); }}><Upload size={42} /><h2>Drop an image to start editing</h2><p>PNG, JPEG, WEBP, GIF or SVG. Canvas editing stays in your browser; background removal uploads the selected image.</p><button className={styles.primary} onClick={() => fileInputRef.current?.click()}>Choose Image</button><input ref={fileInputRef} hidden type="file" accept="image/*" onChange={(e) => { const selected = e.target.files?.[0]; if (selected) loadFile(selected); }} />{status && <p className={styles.error}>{status}</p>}</div> : <>
      <div className={styles.workspace} data-sheet={mobileSheet || ""}>
      {mobileWorkspace && <header className={styles.mobileHeader}>
        <div className={styles.mobileTitle}><Link href="/editor" aria-label="Back to editors"><ArrowLeft size={20}/></Link><h1>Image Editor</h1><button aria-label="More image tools" onClick={() => setMobileSheet((value) => value === "more" ? null : "more")}><MoreHorizontal size={20}/></button></div>
        <div className={styles.mobileActions}><button onClick={() => fileInputRef.current?.click()}><FolderOpen size={20}/><span>Open File</span></button><button aria-label="Undo" onClick={undo} disabled={!history.length}><Undo2 size={20}/></button><button aria-label="Redo" onClick={redo} disabled={!future.length}><Redo2 size={20}/></button><button className={styles.mobileExport} disabled={!file} onClick={() => setMobileSheet("export")}><Download size={17}/>Export</button></div>
      </header>}
      <aside className={styles.left}>{toolGroups.map((group) => <div key={group.title}><h3>{group.title}</h3>{group.items.map((item) => { const Icon = item.icon; return <button key={item.id} className={tool === item.id ? styles.activeTool : ""} onClick={() => setTool(item.id)}><Icon size={17} />{item.label}</button>; })}</div>)}</aside>
        <main className={styles.canvasPanel}><div className={styles.toolbar}><LocalDrafts currentId={sessionId}/>{draftStatus&&<span role="status">{draftStatus}</span>}
          <div className={styles.toolbarRow}>
            <button onClick={undo} disabled={!history.length}><Undo2 size={16} />Undo</button>
            <button onClick={redo} disabled={!future.length}><Redo2 size={16} />Redo</button>
            <button disabled={!file} onClick={() => setCompare((value) => !value)} aria-pressed={compare}>◐ Compare</button>
            <button disabled={!file} onClick={backToOriginal}><RotateCcw size={16} />Reset</button>
          </div>
          <div className={styles.toolbarRow}>
            <span className={styles.zoomLabel}>Zoom</span>
            <div className={styles.zoomGroup}>
              <button aria-label="Zoom out" disabled={!file} onClick={() => { setFit(false); setZoom((value) => Math.max(10, value - 10)); }}><Minus size={16} /></button>
              <input disabled={!file} aria-label="Zoom percentage" type="number" min="10" max="300" value={zoom} onChange={(event) => { setFit(false); setZoom(Math.max(10, Math.min(300, Number(event.target.value) || 100))); }} /><span>%</span>
              <button aria-label="Zoom in" disabled={!file} onClick={() => { setFit(false); setZoom((value) => Math.min(300, value + 10)); }}><Plus size={16} /></button>
            </div>
            <button disabled={!file} onClick={() => { setFit(true); setZoom(100); setPan({ x: 0, y: 0 }); }}><Maximize2 size={16} />Fit</button>
            <button className={styles.replace} onClick={() => fileInputRef.current?.click()}><Upload size={16} />{file ? "Replace Image" : "Open Image"}</button>
          </div>
        </div><div className={styles.canvasWrap} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const selected = event.dataTransfer.files[0]; if (selected) loadFile(selected); }} onPointerDown={(event) => { if (file) { beginCrop(event); beginPan(event); } }} onPointerMove={(event) => { moveCrop(event); movePan(event); }} onPointerUp={() => { endCrop(); endPan(); endDrawing(); }} style={{ cursor: tool === "crop" ? "crosshair" : zoom > 100 ? "grab" : "default" }}><div className={styles.canvasStage} style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${fit ? 1 : zoom / 100})` }}>{imageRef.current ? <canvas ref={canvasRef} onPointerDown={onCanvasPointer} onPointerMove={onCanvasMove} onPointerLeave={() => setTeethCursor(null)} onPointerCancel={() => { teethDrawingRef.current = []; setTeethActive(null); setTeethCursor(null); }} onPointerUp={(event) => { event.stopPropagation(); endDrawing(); if (event.pointerType === "touch") setTeethCursor(null); }} style={{ cursor: tool === "teeth" ? "none" : undefined }} /> : <div className={styles.mobileEmpty}><ImageIcon size={54}/><h2>Open an image to start editing</h2><p>Drag and drop an image here or choose a file below.</p><button className={styles.primary} onClick={() => fileInputRef.current?.click()}><FolderOpen size={20}/>Open Image</button><small>PNG, JPEG, WebP, GIF, SVG</small></div>}{file && tool === "teeth" && teethCursor && <div aria-hidden="true" className={styles.teethCursor} style={{ left: `${teethCursor.x * 100}%`, top: `${teethCursor.y * 100}%`, width: `${teethBrushSize / Math.max(1, canvasRef.current?.width || output.width) * 100}%` }} />}{file && tool === "crop" && <div className={styles.cropOverlay} style={{ left: `${cropDraft.x * 100}%`, top: `${cropDraft.y * 100}%`, width: `${cropDraft.width * 100}%`, height: `${cropDraft.height * 100}%` }} onPointerDown={(event) => { event.stopPropagation(); const point = cropPoint(event); setCropAction({ type: "move", start: point, base: cropDraft }); }}><div className={styles.cropGrid} />{["nw", "ne", "sw", "se", "n", "e", "s", "w"].map((edge) => <span key={edge} className={`${styles.cropHandle} ${styles[`cropHandle${edge}`]}`} onPointerDown={(event) => beginCropResize(event, edge)} />)}</div>}{selectedObject !== null && tool !== "crop" && objects.find((object) => object.id === selectedObject) && <ObjectSelection object={objects.find((object) => object.id === selectedObject)!} bounds={objectBounds(objects.find((object) => object.id === selectedObject)!)} onResize={(event) => { event.stopPropagation(); const object = objects.find((item) => item.id === selectedObject); if (object) setObjectAction({ type: "resize", id: object.id, start: objectPoint(event), base: object, baseObjects: objects }); }} onRotate={(event) => { event.stopPropagation(); const object = objects.find((item) => item.id === selectedObject); if (object) setObjectAction({ type: "rotate", id: object.id, start: objectPoint(event), base: object, baseObjects: objects }); }} />}</div></div><div className={styles.meta}>{file ? output.width : "—"} × {output.height} · {file?.type.split("/")[1]?.toUpperCase()} · {((file?.size || 0) / 1048576).toFixed(1)} MB</div></main>
        <aside className={styles.right} data-export={mobileSheet === "export" ? "true" : "false"} hidden={mobileWorkspace && mobileSheet !== "tool" && mobileSheet !== "export"}>
          {mobileWorkspace && <div className={styles.sheetHeading}><strong>{mobileSheet === "export" ? "Export image" : toolGroups.flatMap(group => group.items).find(item => item.id === tool)?.label}</strong><button aria-label="Close controls" onClick={() => setMobileSheet(null)}><X size={20}/></button></div>}
          <fieldset className={styles.mobileFields} disabled={!file}><Panel tool={tool} adjustments={adjustments} setAdjustments={(next) => commit({ adjustments: next })} selectedFilter={selectedFilter} setSelectedFilter={(value) => commit({ selectedFilter: value })} filterIntensity={filterIntensity} setFilterIntensity={(value) => commit({ filterIntensity: value })} aspect={aspect} setAspect={setAspect} customRatio={customRatio} setCustomRatio={setCustomRatio} cropDraft={cropDraft} applyCrop={applyCrop} cancelCrop={cancelCrop} rotate={(degrees) => commit({ rotation: (rotation + degrees + 360) % 360 })} rotation={rotation} setRotation={(value) => commit({ rotation: value })} flipX={() => commit({ flipX: !flipX })} flipY={() => commit({ flipY: !flipY })} output={output} setOutput={(next) => commit({ output: next })} addObject={addObject} updateObject={(id, patch) => commit({ objects: objects.map((object) => object.id === id ? { ...object, ...patch } : object) })} textValue={textValue} setTextValue={setTextValue} textColor={textColor} setTextColor={setTextColor} brushColor={brushColor} setBrushColor={setBrushColor} brushSize={brushSize} setBrushSize={setBrushSize} watermarkFont={watermarkFont} setWatermarkFont={setWatermarkFont} watermarkSize={watermarkSize} setWatermarkSize={setWatermarkSize} watermarkBold={watermarkBold} setWatermarkBold={setWatermarkBold} watermarkItalic={watermarkItalic} setWatermarkItalic={setWatermarkItalic} teethIntensity={teethIntensity} setTeethIntensity={setTeethIntensity} teethBrushSize={teethBrushSize} setTeethBrushSize={setTeethBrushSize} teethSoftness={teethSoftness} setTeethSoftness={setTeethSoftness} applyWhitening={applyWhitening} resetWhitening={() => { teethDrawingRef.current = []; setTeethActive(null); commit({ teethStrokes: [] }); }} teethMode={teethMode} setTeethMode={setTeethMode} compare={compare} setCompare={setCompare} backgroundRemoval={backgroundRemoval} status={status} reset={reset} download={download} format={format} setFormat={setFormat} quality={quality} setQuality={setQuality} objects={objects} selectedObject={selectedObject} setSelectedObject={setSelectedObject} removeObject={() => { if (selectedObject !== null) commit({ objects: objects.filter((object) => object.id !== selectedObject) }); }} iconForTool={iconForTool} /></fieldset></aside>
      {mobileWorkspace && mobileSheet === "more" && <aside className={styles.moreSheet} aria-label="More image tools"><div className={styles.sheetHeading}><strong>Image tools</strong><button aria-label="Close tools" onClick={() => setMobileSheet(null)}><X size={20}/></button></div><div className={styles.moreTools}>{toolGroups.flatMap(group => group.items).map(item => { const Icon = item.icon; return <button key={item.id} disabled={!file} onClick={() => { setTool(item.id); setMobileSheet("tool"); }}><Icon size={18}/>{item.label}</button>; })}</div><div className={styles.mobileZoom}><button aria-label="Zoom out" disabled={!file} onClick={() => { setFit(false); setZoom(value => Math.max(10, value - 10)); }}><Minus size={18}/></button><span>{fit ? "Fit" : zoom + "%"}</span><button aria-label="Zoom in" disabled={!file} onClick={() => { setFit(false); setZoom(value => Math.min(300, value + 10)); }}><Plus size={18}/></button><button disabled={!file} onClick={() => { setFit(true); setPan({ x: 0, y: 0 }); }}>Fit</button><button disabled={!file} onClick={() => setCompare(value => !value)}>Compare</button><button disabled={!file} onClick={backToOriginal}>Reset</button></div><button className={styles.infoLink} onClick={() => { setMobileInformation(true); setMobileSheet(null); window.history.replaceState(window.history.state, "", "#image-editor-information"); requestAnimationFrame(() => document.getElementById("image-editor-information")?.scrollIntoView()); }}>Tool information and related tools</button></aside>}
      {mobileWorkspace && <nav className={styles.mobileBottom} aria-label="Image editing tools">{([{id:"crop",label:"Crop",icon:Crop},{id:"resize",label:"Resize",icon:Expand},{id:"adjust",label:"Adjust",icon:SlidersHorizontal},{id:"filters",label:"Filters",icon:Palette},{id:"text",label:"Text",icon:Type}] as const).map(item => <button key={item.id} disabled={!file} aria-pressed={mobileSheet === "tool" && tool === item.id} onClick={() => { setTool(item.id); setMobileSheet(mobileSheet === "tool" && tool === item.id ? null : "tool"); }}><item.icon size={20}/><span>{item.label}</span></button>)}<button aria-pressed={mobileSheet === "more"} onClick={() => setMobileSheet(value => value === "more" ? null : "more")}><MoreHorizontal size={20}/><span>More</span></button></nav>}
      </div><input ref={fileInputRef} hidden type="file" accept="image/*" onChange={(e) => { const selected = e.target.files?.[0]; if (selected) loadFile(selected); }} />
    </>}
  </div></div><div id="image-editor-information" className={styles.publicRecommendations}><RecommendedTools toolId={recommendationToolId} /></div></main></div>;
}

function ObjectSelection({ object, bounds, onResize, onRotate, onMove = () => undefined, onEnd = () => undefined }: { object: EditorObject; bounds: { left: number; right: number; top: number; bottom: number }; onResize: (event: React.PointerEvent<HTMLSpanElement>) => void; onRotate: (event: React.PointerEvent<HTMLSpanElement>) => void; onMove?: (event: React.PointerEvent<HTMLDivElement>) => void; onEnd?: () => void }) {
  const left = Math.max(0, bounds.left * 100);
  const top = Math.max(0, bounds.top * 100);
  const width = Math.max(3, (bounds.right - bounds.left) * 100);
  const height = Math.max(3, (bounds.bottom - bounds.top) * 100);
  return <div className={styles.objectSelection} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, transform: `rotate(${object.rotate}deg)` }} onPointerDown={(event) => event.stopPropagation()} onPointerMove={onMove} onPointerUp={onEnd}><span className={styles.rotateHandle} onPointerDown={onRotate} />{["nw", "ne", "sw", "se"].map((edge) => <span key={edge} className={`${styles.objectHandle} ${styles[`objectHandle${edge}`]}`} onPointerDown={onResize} />)}</div>;
}

type PanelProps = { tool: Tool; adjustments: Adjustments; setAdjustments: (value: Adjustments) => void; selectedFilter: string; setSelectedFilter: (value: string) => void; filterIntensity: number; setFilterIntensity: (value: number) => void; aspect: Aspect; setAspect: (value: Aspect) => void; customRatio: { width: number; height: number }; setCustomRatio: (value: { width: number; height: number }) => void; cropDraft: { x: number; y: number; width: number; height: number }; applyCrop: () => void; cancelCrop: () => void; rotate: (degrees: number) => void; rotation: number; setRotation: (value: number) => void; flipX: () => void; flipY: () => void; output: { width: number; height: number }; setOutput: (value: { width: number; height: number }) => void; addObject: (kind: EditorObject["kind"], extra?: Partial<EditorObject>) => void; updateObject: (id: number, patch: Partial<EditorObject>) => void; textValue: string; setTextValue: (value: string) => void; textColor: string; setTextColor: (value: string) => void; brushColor: string; setBrushColor: (value: string) => void; brushSize: number; setBrushSize: (value: number) => void; watermarkFont: string; setWatermarkFont: (value: string) => void; watermarkSize: number; setWatermarkSize: (value: number) => void; watermarkBold: boolean; setWatermarkBold: (value: boolean) => void; watermarkItalic: boolean; setWatermarkItalic: (value: boolean) => void; teethIntensity: number; setTeethIntensity: (value: number) => void; teethSoftness?: number; setTeethSoftness?: (value: number) => void; teethBrushSize: number; setTeethBrushSize: (value: number) => void; teethMode: "brush" | "erase"; setTeethMode: (value: "brush" | "erase") => void; applyWhitening: () => void; resetWhitening: () => void; compare: boolean; setCompare: (value: boolean) => void; backgroundRemoval: () => void; status: string; reset: () => void; download: () => void; format: Format; setFormat: (value: Format) => void; quality: number; setQuality: (value: number) => void; objects: EditorObject[]; selectedObject: number | null; setSelectedObject: (value: number | null) => void; removeObject: () => void; iconForTool: Map<Tool, typeof Crop> };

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
    {tool === "teeth" && <><p className={styles.hint}>Brush over teeth to gently reduce yellow tones while preserving the original texture. Processing stays on the canvas.</p>{sliderValue("Brush size", props.teethBrushSize, 12, 140, props.setTeethBrushSize)}{sliderValue("Whitening intensity", props.teethIntensity, 0, 100, props.setTeethIntensity)}{sliderValue("Softness", props.teethSoftness ?? 60, 0, 100, props.setTeethSoftness ?? (() => undefined))}<div className={styles.twoButtons}><button className={props.teethMode === "brush" ? styles.selected : ""} onClick={() => props.setTeethMode("brush")}>Brush</button><button className={props.teethMode === "erase" ? styles.selected : ""} onClick={() => props.setTeethMode("erase")}>Erase</button></div><div className={styles.twoButtons}><button onClick={() => props.setCompare(!props.compare)}>Before / After</button><button onClick={props.resetWhitening}><RotateCcw size={16} />Reset Whitening</button></div><button className={styles.primaryWide} onClick={props.applyWhitening}>Apply Whitening</button></>}
    {tool === "text" && <><label>Text<input value={props.textValue} onChange={(e) => props.setTextValue(e.target.value)} /></label><ColorControl label="Text colour" value={props.textColor} onChange={props.setTextColor} /><button className={styles.primaryWide} onClick={() => props.addObject("text", { text: props.textValue, color: props.textColor })}><Type size={16} />Add Text</button></>}
    {tool === "draw" && <><ColorControl label="Brush colour" value={props.brushColor} onChange={props.setBrushColor} />{sliderValue("Brush size", props.brushSize, 1, 40, props.setBrushSize)}<p className={styles.hint}>Draw directly on the canvas with your pointer or finger.</p></>}
    {tool === "shapes" && <><ColorControl label="Shape colour" value={props.textColor} onChange={props.setTextColor} /><div className={styles.grid}><button onClick={() => props.addObject("shape", { shape: "rect", color: props.textColor })}><Square size={18} />Rectangle</button><button onClick={() => props.addObject("shape", { shape: "circle", color: props.textColor })}>● Circle</button><button onClick={() => props.addObject("shape", { shape: "star", color: props.textColor })}>★ Star</button></div></>}
    {tool === "stickers" && <div className={styles.grid}>{["✨", "❤️", "⭐", "🔥", "🎉", "👍"].map((emoji) => <button key={emoji} onClick={() => props.addObject("sticker", { emoji })}>{emoji}</button>)}</div>}
    {tool === "frames" && <><ColorControl label="Frame colour" value={props.textColor} onChange={props.setTextColor} /><button className={styles.primaryWide} onClick={() => props.addObject("shape", { shape: "rect", scale: 4, color: props.textColor, opacity: .18 })}><Frame size={16} />Add Frame</button><p className={styles.hint}>Frames are editable overlays and remain part of the local export.</p></>}
    {tool === "watermark" && <><label>Watermark<input value={props.textValue} onChange={(e) => props.setTextValue(e.target.value)} /></label><ColorControl label="Text colour" value={props.textColor} onChange={props.setTextColor} /><label>Font family<select value={props.watermarkFont} onChange={(e) => props.setWatermarkFont(e.target.value)}><option>Space Grotesk</option><option>Arial</option><option>Georgia</option><option>monospace</option></select></label><label>Font size<input type="number" min="8" max="160" value={props.watermarkSize} onChange={(e) => props.setWatermarkSize(Math.max(8, Number(e.target.value)))} /></label><div className={styles.twoButtons}><button className={props.watermarkBold ? styles.selected : ""} onClick={() => props.setWatermarkBold(!props.watermarkBold)}>Bold</button><button className={props.watermarkItalic ? styles.selected : ""} onClick={() => props.setWatermarkItalic(!props.watermarkItalic)}>Italic</button></div><button className={styles.primaryWide} onClick={() => { const selected = props.objects.find((object) => object.id === props.selectedObject && object.kind === "watermark"); if (selected) props.updateObject(selected.id, { text: props.textValue, color: props.textColor, fontFamily: props.watermarkFont, fontSize: props.watermarkSize, bold: props.watermarkBold, italic: props.watermarkItalic }); else props.addObject("watermark", { text: props.textValue, color: props.textColor, fontFamily: props.watermarkFont, fontSize: props.watermarkSize, bold: props.watermarkBold, italic: props.watermarkItalic }); }}><ImageIcon size={16} />{props.selectedObject !== null && props.objects.some((object) => object.id === props.selectedObject && object.kind === "watermark") ? "Update Watermark" : "Add Watermark"}</button></>}
    {tool === "background" && <><p className={styles.hint}>Background removal uploads the selected source image to ZipDrop’s backend. Other canvas edits run locally.</p><button className={styles.primaryWide} onClick={props.backgroundRemoval}><Wand2 size={16} />Remove Background</button></>}
    {props.objects.length > 0 && <div className={styles.objectList}><h3>Added objects</h3>{props.objects.map((object) => <div key={object.id}><button className={props.selectedObject === object.id ? styles.selected : ""} onClick={() => props.setSelectedObject(object.id)}>{object.text || object.emoji || object.shape}<Trash2 size={14} onClick={(e) => { e.stopPropagation(); props.setSelectedObject(object.id); props.removeObject(); }} /></button>{props.selectedObject === object.id && <><label className={styles.slider}>Move X<input type="range" min="0" max="1" step=".01" value={object.x} onChange={(e) => props.updateObject(object.id, { x: Number(e.target.value) })} /></label><label className={styles.slider}>Move Y<input type="range" min="0" max="1" step=".01" value={object.y} onChange={(e) => props.updateObject(object.id, { y: Number(e.target.value) })} /></label><label className={styles.slider}>Scale<input type="range" min=".2" max="4" step=".05" value={object.scale} onChange={(e) => props.updateObject(object.id, { scale: Number(e.target.value) })} /></label><label className={styles.slider}>Rotate<input type="range" min="-180" max="180" value={object.rotate} onChange={(e) => props.updateObject(object.id, { rotate: Number(e.target.value) })} /></label></>}</div>)}</div>}
    <div className={styles.export}><button className={styles.download} onClick={props.download}><Download size={17} />Download Image<ChevronDown size={16} /></button><div className={styles.twoFields}><label>Format<select value={props.format} onChange={(e) => props.setFormat(e.target.value as Format)}><option value="jpeg">JPEG</option><option value="png">PNG</option><option value="webp">WEBP</option></select></label><label>Quality<select value={props.quality} onChange={(e) => props.setQuality(Number(e.target.value))}><option value="1">100%</option><option value=".9">90%</option><option value=".75">75%</option><option value=".6">60%</option></select></label></div></div>{props.status && <p className={styles.error}>{props.status}</p>}
  </div>;
}

function sliderValue(label: string, value: number, min: number, max: number, onChange: (value: number) => void) { return <label className={styles.slider}><span>{label}<output>{value}</output></span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>; }

function ColorControl({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const presets = ["#078c91", "#000000", "#ffffff", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899"];
  const normalized = /^#[0-9a-f]{6}$/i.test(value) ? value : "#078c91";
  return <div className={styles.colorControl}><span>{label}</span><div className={styles.colorControlLabel}><span className={styles.colorSwatch} style={{ backgroundColor: normalized }} aria-hidden="true" /><input className={styles.colorHex} aria-label={`${label} HEX`} value={normalized.toUpperCase()} onChange={(event) => { const next = event.target.value.startsWith("#") ? event.target.value : `#${event.target.value}`; if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next); }} /><input className={styles.colorNative} type="color" aria-label={`${label} picker`} value={normalized} onChange={(event) => onChange(event.target.value)} /></div><div className={styles.colorPresets}>{presets.map((preset) => <button key={preset} type="button" aria-label={`${label} ${preset}`} className={`${styles.colorPreset} ${normalized.toLowerCase() === preset ? styles.colorPresetSelected : ""}`} style={{ backgroundColor: preset }} onClick={() => onChange(preset)} />)}</div></div>;
}

function sourceForPreview(): string {
  if (typeof document === "undefined") return "";
  const canvas = document.querySelector("canvas") as HTMLCanvasElement | null;
  return canvas?.toDataURL("image/jpeg", .75) || "";
}
