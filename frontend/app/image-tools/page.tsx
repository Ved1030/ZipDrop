import CategoryPage from "@/components/category/CategoryPage";
import CategoryInformation from "@/components/category/CategoryInformation";
import { categoryMetadata } from "@/lib/categoryMetadata";
export const metadata = categoryMetadata("image-tools");
export default function Page() { return <CategoryPage categoryId="image-tools"><CategoryInformation categoryId="image-tools" /></CategoryPage>; }
