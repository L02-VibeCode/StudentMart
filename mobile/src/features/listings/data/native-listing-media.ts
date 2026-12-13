import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import type { AuthCoordinator } from "../../auth/business/auth-coordinator";
import { AuthError } from "../../auth/business/auth";
import { MAX_LISTING_IMAGE_BYTES, type ListingImageAsset } from "../business/listing-media";
import { createListingMediaRepository } from "./listing-media-repository";

const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_IMAGE_SIDE = 12_000;

/**
 * Convert the selected still photo to JPEG on-device before it reaches the API.
 * This lets iOS HEIC/HEIF and other formats supported by the native image decoder
 * work without weakening the backend's MIME/content validation.
 */
async function normalizePickedPhoto(asset: ImagePicker.ImagePickerAsset): Promise<ListingImageAsset> {
  if (!asset.width || !asset.height || asset.width > MAX_IMAGE_SIDE || asset.height > MAX_IMAGE_SIDE || asset.width * asset.height > MAX_IMAGE_PIXELS) {
    throw new AuthError("VALIDATION_ERROR", "Ảnh tối đa 24 megapixel và mỗi chiều không quá 12000 px.");
  }

  let converted: ImageManipulator.ImageResult;
  try {
    converted = await ImageManipulator.manipulateAsync(
      asset.uri,
      [],
      { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG },
    );
  } catch {
    throw new AuthError("UNSUPPORTED_MEDIA_TYPE", "Không đọc được định dạng ảnh này trên thiết bị. Hãy thử lưu ảnh thành JPG rồi chọn lại.");
  }

  let file: File;
  try {
    file = new File(converted.uri);
    if (!file.exists || file.size <= 0) throw new Error("Empty converted image");
  } catch {
    throw new AuthError("LOCAL_FILE_UNAVAILABLE", "Không đọc được ảnh đã xử lý. Hãy chọn lại từ thư viện.");
  }

  if (file.size > MAX_LISTING_IMAGE_BYTES) {
    throw new AuthError("PAYLOAD_TOO_LARGE", "Mỗi ảnh sau khi tối ưu cần tối đa 10 MiB.");
  }

  return {
    uri: converted.uri,
    name: `listing-${Date.now()}.jpg`,
    mimeType: "image/jpeg",
    size: file.size,
    width: converted.width,
    height: converted.height,
  };
}

export async function pickListingImages(remaining: number, source: "library" | "camera" = "library"): Promise<ListingImageAsset[] | null> {
  let assets: ImagePicker.ImagePickerAsset[];

  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new AuthError(
        permission.canAskAgain ? "CAMERA_DENIED" : "CAMERA_BLOCKED",
        permission.canAskAgain
          ? "Bạn chưa cho phép chụp ảnh. Hãy thử lại hoặc chọn ảnh từ thư viện."
          : "Quyền camera đã bị tắt. Mở cài đặt thiết bị để cho phép chụp ảnh.",
      );
    }
    const photo = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    if (photo.canceled) return null;
    assets = photo.assets;
  } else {
    // The system picker grants access only to the selected photos.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      orderedSelection: true,
      quality: 1,
    });
    if (result.canceled) return null;
    assets = result.assets;
  }

  // Process sequentially to avoid decoding several full-resolution photos at once.
  const normalized: ListingImageAsset[] = [];
  for (const asset of assets) normalized.push(await normalizePickedPhoto(asset));
  return normalized;
}

export function createNativeListingMediaRepository(origin: string, auth: AuthCoordinator) {
  return createListingMediaRepository(origin, auth, expoFetch, asset => {
    let file: File;
    try {
      file = new File(asset.uri);
      if (!file.exists || file.size <= 0) throw new Error();
    } catch {
      throw new AuthError("LOCAL_FILE_UNAVAILABLE", "Không đọc được ảnh đã chọn. Hãy chọn lại từ thư viện.");
    }
    if (file.size > MAX_LISTING_IMAGE_BYTES) {
      throw new AuthError("PAYLOAD_TOO_LARGE", "Mỗi ảnh tối đa 10 MiB.");
    }
    const body = new FormData();
    body.append("file", file, asset.name);
    return body;
  });
}
