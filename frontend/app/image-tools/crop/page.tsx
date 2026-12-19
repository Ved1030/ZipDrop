import ImageEditor from "@/components/image/ImageEditor";

export default function Page() {
 return <ImageEditor recommendationToolId="crop-image" pageTitle="Image Cropper" pageDescription="Choose the part of an image to keep using a free selection, a preset aspect ratio or a custom ratio in the crop workspace." backHref="/image-tools" backLabel="Back to image tools" />;
}
