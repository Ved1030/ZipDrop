import { notFound } from "next/navigation";
import Link from "next/link";
import { Type, Hash, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import ToolSeoContent from "@/components/seo/ToolSeoContent";
import TextWorkspace from "@/components/text/TextWorkspace";
import { TOOL_GUIDES } from "@/data/toolGuides";
import { textRoot, textTools } from "@/config/textTools";
import { toolMetadata } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return textTools.map(({slug})=>({slug})); }
export async function generateMetadata({params}:Props) {
  const { slug } = await params;
  const tool = textTools.find((entry)=>entry.slug===slug);
  if (!tool) notFound();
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
  const Icon = tool.category==="Text Analysis" ? Hash : tool.category==="Text Formatting" ? Type : Search;
  const guides = TOOL_GUIDES["share-file"].filter((guide)=>guide.href.endsWith("share-text-files-between-devices"));
  const privacy = ["Text is processed locally in your browser.","Your text is never uploaded to our servers.","No account is required."];
  const howTo = [
    tool.id==="text-compare" ? "Paste an original and a modified copy." : "Paste text or open a UTF-8 TXT file.",
    tool.tip,
    "Copy the result or download it as a file.",
  ];
  const faqs = [{question:"Does ZipDrop upload my text?",answer:privacy[1]}];
  return <><Navbar/><main className="zd-tool-shell"><div className="zd-tool-container">
    <UnifiedToolHeader backHref={textRoot} backLabel="Text Tools" icon={<Icon size={22}/>} title={tool.title}
      description={tool.description} relatedLinks={[...related.slice(0,2).map((item)=>({href:item.href,label:item.title})),
        {href:textRoot,label:"All text tools"}]}/>
    <TextWorkspace key={tool.id} tool={tool} />
    <nav className="zd-tool-guides" aria-label="Related guides"><h2>Related guides</h2><ul>
      {guides.map((guide)=><li key={guide.href}><Link href={guide.href}>{guide.label}</Link></li>)}
    </ul></nav>
    <RecommendedTools toolId={tool.id}/>
    <ToolSeoContent content={{name:tool.title,path:tool.href,intro:`${tool.description} This free text tool is designed for quick browser-based editing and checking without an account.`,applicationCategory:"UtilitiesApplication",
      category:"Text Tools", features:[tool.tip,privacy[0]], howTo, faqs,
      privacy:privacy[0], links:related.map((item)=>({href:item.href,label:item.title}))}}/>
  </div></main></>;
}
