import ImageEditor from "@/components/image/ImageEditor";
import { MEDIA_TOOL_CONTENT } from "@/data/mediaToolContent";
const content = MEDIA_TOOL_CONTENT["/image-tools/teeth-whitening"];
export default function Page() {
 return <ImageEditor recommendationToolId="teeth-whitening" pageTitle={content.h1} pageDescription={content.intro} backHref="/image-tools" backLabel="Back to image tools" />;
}
