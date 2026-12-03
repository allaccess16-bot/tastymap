export type Restaurant = {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  area: string;
  address: string | null;
  address_detail: string | null;
  jibun_address: string | null;
  address_note: string | null;
  lat: number;
  lng: number;
  signature: string | null;
  price_level: number | null;
  meal_times: string[];
  hours: string | null;
  phone: string | null;
  parking: string | null;
  description: string | null;
  tags: string[];
  has_private_room: boolean;
  good_for_vip: boolean;
  good_for_group: boolean;
  location_verified: boolean;
  source: string | null;
  created_by: string | null;
  created_at: string;
  drive_min: number | null;
  drive_km: number | null;
  drive_source: "kakao" | "estimate" | null;
  drive_updated_at: string | null;
  kakao_rating: number | null;
  kakao_review_count: number | null;
  kakao_place_url: string | null;
  kakao_checked_at: string | null;
  photo_url: string | null;
  photo_thumb_url: string | null;
  photo_by: string | null;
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
  photo_url?: string | null;
  photo_thumb_url?: string | null;
  created_at: string;
};

type Computed = "drive_min" | "drive_km" | "drive_source" | "drive_updated_at" | "kakao_rating" | "kakao_review_count" | "kakao_place_url" | "kakao_checked_at" | "photo_url" | "photo_thumb_url" | "photo_by";
export type NewRestaurant = Omit<Restaurant, "id" | "source" | "created_at" | "avg_rating" | "review_count" | "vip_votes" | "created_by" | Computed> & {
  created_by: string;
  kakao_place_url?: string | null;
};

export type NewReview = Omit<Review, "id" | "created_at"> & { password: string };
