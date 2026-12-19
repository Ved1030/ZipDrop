import ImageEditor from "@/components/image/ImageEditor";

export default function Page() {
 return <ImageEditor recommendationToolId="image-editor" pageTitle="Image Editor" pageDescription="Edit a single image with canvas tools for cropping, resizing, rotation, colour adjustments and added annotations." backHref="/image-tools" backLabel="Back to image tools" />;
}
