import type { Product } from './product';

export type Banner = {
  image?: string;
  title?: string;
};

export type Offer = {
  title?: string;
  description?: string;
};

export type HomeData = {
  featuredProducts: Product[];
  categories: string[];
  offers: Offer[];
  banners: Banner[];
};
