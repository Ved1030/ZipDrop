export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type PageSizeName = "A3" | "A4" | "A5" | "Letter" | "Legal" | "Custom";

export interface DocumentLayout {
  pageSize: PageSizeName;
  customWidth?: number;
  customHeight?: number;
  orientation: "portrait" | "landscape";
  margins: PageMargins;
  columns: 1 | 2;
  headerText: string;
  footerText: string;
  firstPageHeaderText: string;
  firstPageFooterText: string;
  showPageNumbers: boolean;
}

export interface PageInfo {
  id: string;
  index: number;
  width: number;
  height: number;
  thumbnailHtml: string;
  thumbnailWidth: number;
  thumbnailHeight: number;
}

/** Presentation coordinates only; never serialized into ProseMirror content. */
export interface MeasuredPage {
  sectionIndex?: number;
  notePage?: boolean;
  noteHtml?: string;
  noteOffset?: number;
  index: number;
  number: number;
  top: number;
  width: number;
  height: number;
  contentHeight: number;
  usableWidth: number;
  usableHeight: number;
  margins: PageMargins;
  from: number;
  to: number;
  html: string;
  oversized: boolean;
  fragments?: Array<{ from: number; to: number; kind: string; block: number }>;
  warnings?: string[];
}

export interface SelectionStyles {
  fontFamily?: string;
  fontSize?: string;
  color?: string;
  lineHeight?: string;
  spaceBefore?: string;
  spaceAfter?: string;
}

export interface PaginatedEditorHandle {
  getHTML(): string;
  setHTML(html: string): void;
  focus(position?: "start" | "end"): void;
  scrollToPage(index: number): void;
  exec(command: string, value?: string): boolean;
  queryState(command: string): boolean;
  insertPageBreak(): void;
  requestReflow(preserveCaret?: boolean): void;
  setSpellCheck(on: boolean): void;
  getActiveArticle(): HTMLElement | null;
  getSelectionStyles(): SelectionStyles;
  getSelectionBlock(): HTMLElement | null;
  selectAll(): void;
  focusEnd(): void;
}
