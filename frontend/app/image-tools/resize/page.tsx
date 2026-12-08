import ImageEditor from "@/components/image/ImageEditor";

export default function ImageResizerPage() {
  return <ImageEditor recommendationToolId="resize-image" pageTitle="Image Resizer" pageDescription="Resize images to custom dimensions while preserving their proportions." backHref="/conversion?category=image-tools" backLabel="Back to image tools" />;
}
