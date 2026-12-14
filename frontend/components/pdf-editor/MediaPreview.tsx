"use client";
import {useRef} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import type {PageLayout} from '@/lib/pdf-editor/coordinates';
import type {PdfObject,ImageAsset} from '@/lib/pdf-editor/objects';
import type {AnnotationEditor} from './useAnnotationEditor';
import PdfPageSurface from './PdfPageSurface';
import AnnotationLayer from './AnnotationLayer';
import styles from './MediaTools.module.css';
export default function MediaPreview({pdf,page,objects,assets,editor}:{pdf:PDFDocumentProxy;page:PageLayout;objects:PdfObject[];assets:Record<string,ImageAsset>;editor:AnnotationEditor}){const root=useRef<HTMLDivElement>(null),scale=Math.min(340/page.width,180/page.height),preview={...editor,objects,enabled:false};return <div ref={root} className={styles.preview} aria-label={`Watermark live preview, page ${page.index+1}`}><PdfPageSurface pdf={pdf} page={page} scale={scale} root={root} thumbnail overlay={<AnnotationLayer page={page} scale={scale} editor={preview} assets={assets} readOnly/>} underlay={<AnnotationLayer page={page} scale={scale} editor={preview} assets={assets} readOnly underlay/>}/></div>;}
