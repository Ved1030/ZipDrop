import CategoryPage from "@/components/category/CategoryPage";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("pdf-tools");
export default function Page() { return <CategoryPage categoryId="pdf-tools"><CategoryInformation categoryId="pdf-tools" /></CategoryPage>; }
