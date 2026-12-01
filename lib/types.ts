export type Restaurant = {
  id: string;
  name: string;
  category: string;
  area: string;
  address: string | null;
  lat: number;
  lng: number;
  signature: string | null;
  price_level: number | null;
  description: string | null;
  tags: string[];
  has_private_room: boolean;
  good_for_vip: boolean;
  good_for_group: boolean;
  location_verified: boolean;
  source: string | null;
  created_by: string | null;
  created_at: string;
  avg_rating: number;
  review_count: number;
  vip_votes: number;
};

export type Review = {
  id: string;
  restaurant_id: string;
  nickname: string;
  rating: number;
  comment: string;
  visit_purpose: string | null;
  created_at: string;
};

export type NewRestaurant = Pick<
  Restaurant,
  "name" | "category" | "area" | "address" | "lat" | "lng" | "signature" | "price_level" | "description" | "has_private_room" | "good_for_vip" | "good_for_group" | "location_verified"
> & { tags: string[]; created_by: string };

export type NewReview = Omit<Review, "id" | "created_at"> & { password: string };
