import ImageEditor from "@/components/image/ImageEditor";

export default function ImageCropperPage() {
  return <ImageEditor recommendationToolId="crop-image" pageTitle="Image Cropper" pageDescription="Crop images precisely with free-form and preset aspect ratios." backHref="/conversion?category=image-tools" backLabel="Back to image tools" />;
}
