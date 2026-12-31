import { ReviewPageClient } from "@/components/share/review-page-client";

export default async function ShareReviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ReviewPageClient token={token} />;
}
