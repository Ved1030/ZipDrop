import CompressionDirectorySchema from "@/components/category/CompressionDirectorySchema";
import CompressionDirectory from "@/components/category/CompressionDirectory";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("compression-tools");
export default function Page() { return <><CompressionDirectorySchema /><CompressionDirectory><CategoryInformation categoryId="compression-tools" /></CompressionDirectory></>; }
