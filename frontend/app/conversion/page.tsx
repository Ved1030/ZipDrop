import ConversionDirectory from "@/components/category/ConversionDirectory";
import ConversionDirectorySchema from "@/components/conversion/ConversionDirectorySchema";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("conversion-tools");
export default function Page() { return <><ConversionDirectorySchema /><ConversionDirectory><CategoryInformation categoryId="conversion-tools" /></ConversionDirectory></>; }
