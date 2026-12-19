import ImageEditor from "@/components/image/ImageEditor";

export default function Page() {
 return <ImageEditor recommendationToolId="resize-image" pageTitle="Image Resizer" pageDescription="Set an image's pixel width and height or use a dimension preset, then download the resized still image." backHref="/image-tools" backLabel="Back to image tools" />;
}
