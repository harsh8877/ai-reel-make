import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, AppError } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { User } from "../models/User.js";

export const userRouter = Router();
userRouter.use(requireAuth);

const toggleFavouriteSchema = z.object({
  section: z.enum(["subtitles", "colours", "effects"]),
  itemId: z.string().trim().min(1).max(80),
  favourited: z.boolean(),
});

/**
 * GET /api/users/me/favourites
 * Returns the authenticated user's persisted favourites for subtitles, colours, and effects.
 */
userRouter.get(
  "/me/favourites",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const user = await User.findById(authUser.userId).lean();
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    res.json({
      favourites: {
        subtitles: user.favourites?.subtitles ?? [],
        colours: user.favourites?.colours ?? [],
        effects: user.favourites?.effects ?? [],
      },
    });
  })
);

/**
 * PATCH /api/users/me/favourites
 * Atomically adds or removes an item ID in the user's favourites list.
 */
userRouter.patch(
  "/me/favourites",
  validate({ body: toggleFavouriteSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { section, itemId, favourited } = req.body as z.infer<typeof toggleFavouriteSchema>;
    const pathKey = `favourites.${section}`;

    const update = favourited
      ? { $addToSet: { [pathKey]: itemId } }
      : { $pull: { [pathKey]: itemId } };

    const user = await User.findByIdAndUpdate(authUser.userId, update, { new: true }).lean();
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    res.json({
      favourites: {
        subtitles: user.favourites?.subtitles ?? [],
        colours: user.favourites?.colours ?? [],
        effects: user.favourites?.effects ?? [],
      },
    });
  })
);
