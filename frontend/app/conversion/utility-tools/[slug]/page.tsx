import { notFound } from "next/navigation";
import dynamic from "next/dynamic";
import { Wrench } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import ToolSeoContent from "@/components/seo/ToolSeoContent";
import CodecWorkspace from "@/components/utility/CodecWorkspace";
import PasswordWorkspace from "@/components/utility/PasswordWorkspace";
import { getRegisteredTool } from "@/config/toolRegistry";
import { utilityRecommendations, utilityRoot, utilityTools } from "@/config/utilityTools";
import { toolMetadata } from "@/lib/seo";
const FileWorkspace = dynamic(() => import("@/components/utility/FileWorkspace"));
const QrWorkspace = dynamic(() => import("@/components/utility/QrWorkspace"));

type Props = {params: Promise<{ slug: string }>};
export const dynamicParams = false;
export function generateStaticParams() {
  return utilityTools.map(({slug}) => ({slug}));
}

function getUtility(slug: string) {
  const tool = utilityTools.find(tool => tool.slug === slug);
  if (!tool) notFound();
  return tool;
}

export async function generateMetadata({params}: Props) {
  const { slug } = await params;
  const tool = getUtility(slug);
  const metadata: Record<string, {title: string; description: string}> = {
    "qr-generator": {title:"Free QR Code Generator with Logo – No Sign-up", description:"Create QR codes for websites, text, Wi-Fi, contacts and events. Add a logo, customize the design, and download PNG or SVG files free."},
    "password-generator": {title:"Strong Password Generator – Free Online", description:"Generate strong random passwords or passphrases online. Choose length and character types, then copy the result without creating an account."},
    "file-hash": {title:"File Hash Generator – MD5, SHA-256 Online", description:"Calculate MD5, SHA-1, SHA-256, SHA-384 and SHA-512 checksums for a file in your browser and compare the result with a trusted hash."},
    "file-type-detector": {title:"File Type Detector – Check the Real Format", description:"Check a file's binary signature, MIME type and detected format. Compare it with the filename extension and inspect header bytes locally."},
    "metadata-viewer": {title:"File Metadata Viewer – EXIF & Document Info", description:"Inspect available image, PDF and DOCX metadata, including author fields and GPS data, before sharing a file online."},
    "base64-encode": {title:"Base64 Encoder Online – Free & Fast", description:"Encode Unicode text or a file as Base64 in your browser. Create standard or URL-safe output and download encoded data when needed."},
    "base64-decode": {title:"Base64 Decoder Online – Free & Fast", description:"Decode Base64 strings and data URIs into readable UTF-8 text or downloadable binary data directly in your browser."},
    "url-encode": {title:"URL Encoder Online – Percent-Encode Text", description:"Percent-encode text, query values or a complete URL for safe use in links and forms, with clear browser-based output."},
    "url-decode": {title:"URL Decoder Online – Decode Percent-Encoding", description:"Decode percent-encoded URLs and query values in your browser. Inspect parameters without opening the destination URL."},
  };
  const selected = metadata[tool.id] ?? {title:`${tool.title} Online`, description:tool.description};
  return toolMetadata({title:selected.title, description:selected.description, path:tool.href});
}

const base64Guide = {href:"https://developer.mozilla.org/en-US/docs/Glossary/Base64", label:"What is Base64?"};
const percentGuide = {href:"https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding", label:"Percent encoding explained"};
const guides = {
  "base64-encode":[base64Guide],
  "base64-decode":[base64Guide],
  "url-encode":[percentGuide],
  "url-decode":[percentGuide, {href:"https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams", label:"How query parameters work"}],
  "password-generator":[{href:"https://www.eff.org/dice", label:"EFF guide to random passphrases"}],
  "file-hash":[{href:"https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest",label:"How browser hashing works"}],
  "file-type-detector":[{href:"https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/MIME_types/Common_types",label:"Common file types and MIME types"}],
  "metadata-viewer":[{href:"https://ssd.eff.org/module/attending-protest",label:"Photo metadata and privacy"}],
  "qr-generator":[{href:"https://www.qrcode.com/en/about/standards.html",label:"QR code standards"}],
};

export default async function UtilityToolPage({params}: Props) {
  const { slug } = await params;
  const {id,title,description,tip} = getUtility(slug);
  const Icon = getRegisteredTool(id)?.icon ?? Wrench;
  const relatedLinks = utilityRecommendations[id].slice(0, 2).flatMap(relatedId => {
    const related = getRegisteredTool(relatedId);
    return related ? [{href:related.href,label:related.name}] : [];
  });
  const seoIntro = `${description} Use the controls on this page to complete the task and review the result before downloading it.`;
  const howTo = [
    id.startsWith("file-") || id === "metadata-viewer" ? "Choose a file and review the available options." : "Enter text, a URL or the values required by the selected tool.",
    "Run the tool and review the generated result.",
    "Copy or download the result when it is ready.",
  ];
  const faqs = [
    {question:`What does ${title} do?`, answer:description},
    {question:"Do I need an account?", answer:"No account is required to use this tool."},
    {question:"Can I review the result before downloading it?", answer:"Yes. Review the result shown by the tool before copying or downloading it."},
  ];
  return <><Navbar /><main className="zd-tool-shell"><div className="zd-tool-container">
    {id !== "qr-generator" && <UnifiedToolHeader backHref={utilityRoot} backLabel="Utility Tools" icon={<Icon size={22} />}
      title={title} description={description} relatedLinks={[...relatedLinks, {href:utilityRoot,label:"All utility tools"}]} />}
    {id === "password-generator" ? <PasswordWorkspace tip={tip} />
      : id === "qr-generator" ? <QrWorkspace title={title} description={description} relatedLinks={[...relatedLinks, {href:utilityRoot,label:"All utility tools"}]} />
      : id === "file-hash" || id === "file-type-detector" || id === "metadata-viewer"
        ? <FileWorkspace id={id==="file-type-detector"?"file-type":id==="metadata-viewer"?"metadata":id} tip={tip} />
        : <CodecWorkspace id={id} tip={tip} />}
    <nav className="zd-tool-guides" aria-label="Related guides"><h2>Related guides</h2><ul>
      {guides[id].map(({href,label}) => <li key={href}><a href={href}>{label}</a></li>)}
    </ul></nav>
    <RecommendedTools toolId={id} limit={8} />
    <ToolSeoContent content={{name:title,path:utilityTools.find(tool=>tool.id===id)!.href,intro:seoIntro,applicationCategory:"UtilitiesApplication",
      category:"Utility Tools",features:[description],howTo,faqs,privacy:"Review the result before downloading it.",links:relatedLinks}} />
  </div></main></>;
}
