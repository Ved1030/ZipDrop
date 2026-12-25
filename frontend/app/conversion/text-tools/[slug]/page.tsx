import { notFound } from "next/navigation";
import { Type, Hash, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import TextUtilityToolInformation from "@/components/seo/TextUtilityToolInformation";
import TextWorkspace from "@/components/text/TextWorkspace";
import { ToolWorkspaceFrame } from "@/components/tool/ToolWorkspaceFrame";
import { textRoot, textTools } from "@/config/textTools";
import { toolMetadata } from "@/lib/seo";
import { getTextUtilityContent } from "@/data/textUtilityToolContent";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return textTools.map(({slug})=>({slug})); }
export async function generateMetadata({params}:Props) {
  const { slug } = await params;
  const tool = textTools.find((entry)=>entry.slug===slug);
  if (!tool) notFound();
  const content = getTextUtilityContent(tool.href);
  if (content) return toolMetadata({title: content.title, description: content.description, path: content.path});
  const descriptions: Record<string, string> = {
    "word-counter":"Count words, characters, paragraphs and reading time in a draft online. Paste text, review the totals, and adjust the word goal as you write.",
    "character-counter":"Count characters with or without spaces, visible graphemes, UTF-16 units and UTF-8 bytes. Useful for posts, forms and message limits.",
    "sentence-counter":"Count sentences in text and review sentence length online. Paste a draft to identify long sentences and improve readability before publishing.",
    "case-converter":"Convert text to uppercase, lowercase, title case, sentence case, camelCase and other formats online. Paste text and copy the converted result.",
    "remove-extra-spaces":"Remove extra spaces, tabs and blank lines from copied text online. Clean up paragraphs and lists while keeping the useful text content intact.",
    "remove-duplicate-lines":"Remove duplicate lines from text online or extract the lines that repeat. Paste a list, choose the comparison options, and download the cleaned result.",
    "text-formatter":"Format text online by joining, splitting, numbering and cleaning values with reusable options. Paste content, choose a preset, and copy the formatted result.",
    "text-sorter":"Sort lines, words and delimited values online by alphabet, number, length or natural order. Choose the split and output options before copying the result.",
    "text-compare":"Compare two text drafts online and inspect inserted, removed and changed content. Paste both versions, review the differences, and export the text diff.",
    "find-replace":"Find and replace text online using literal searches or regular expressions. Paste content, review each match, and copy the updated text when finished.",
  };
  const titles: Record<string, string> = {
    "word-counter":"Word Counter – Count Words & Characters",
    "character-counter":"Character Counter – With and Without Spaces",
    "sentence-counter":"Sentence Counter – Count Sentences Online",
    "case-converter":"Case Converter – UPPER, lower, Title Case",
    "remove-extra-spaces":"Remove Extra Spaces from Text – Free Tool",
    "remove-duplicate-lines":"Remove Duplicate Lines Online – Free",
    "text-formatter":"Text Formatter Online – Clean Up Your Text",
    "text-sorter":"Text Sorter – Sort Lines A–Z, Z–A Online",
    "text-compare":"Text Compare – Find Differences Online",
    "find-replace":"Find and Replace Text Online – Free",
  };
  return toolMetadata({title:titles[tool.id] ?? tool.seoTitle,description:descriptions[tool.id] ?? tool.description,path:tool.href});
}

export default async function TextToolPage({params}:Props) {
  const { slug } = await params;
  const tool = textTools.find((entry)=>entry.slug===slug);
  if (!tool) notFound();
  const related = textTools.filter((entry)=>tool.recommendedTools.slice(0,3).some((id)=>id===entry.id));
  const content = slug === "sorter" || slug === "formatter" ? getTextUtilityContent(tool.href) : undefined;
  const Icon = tool.category==="Text Analysis" ? Hash : tool.category==="Text Formatting" ? Type : Search;
  return <><Navbar/><main className="zd-tool-shell"><div className="zd-tool-container">
    <ToolWorkspaceFrame><UnifiedToolHeader backHref={textRoot} backLabel="Text Tools" icon={<Icon size={22}/>} title={content?.h1 ?? tool.title}
      description={content?.intro ?? tool.description} relatedLinks={[...related.slice(0,2).map((item)=>({href:item.href,label:item.title})),
        {href:textRoot,label:"All text tools"}]}/>
    <TextWorkspace key={tool.id} tool={tool} /></ToolWorkspaceFrame>
    <RecommendedTools toolId={tool.id}/>
    <TextUtilityToolInformation path={tool.href}/>
  </div></main></>;
}
