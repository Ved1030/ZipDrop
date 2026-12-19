import CategoryPage from "@/components/category/CategoryPage";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("document-tools");
export default function Page() { return <CategoryPage categoryId="document-tools"><CategoryInformation categoryId="document-tools" /></CategoryPage>; }
