import { Module, type DynamicModule } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AppConfig } from "../../shared/config/env";
import { CloudinaryListingMediaStorage } from "./data/cloudinary-listing-media-storage";
import { ListingMediaStorage, LISTING_MEDIA_STORAGE } from "./business/listing-media-storage";
import { ListingMediaService } from "./business/listing-media.service";
import { ListingService } from "./business/listing.service";
import { ListingController } from "./presentation/listing.controller";
import { ListingMediaController } from "./presentation/listing-media.controller";

@Module({})
export class ListingsModule {
  static register(config: AppConfig): DynamicModule {
    if (!config.AUTH_RATE_LIMIT_SECRET) throw new Error("Configure AUTH_RATE_LIMIT_SECRET before starting listings");
    return {
      module: ListingsModule,
      controllers: [ListingController, ListingMediaController],
      providers: [
        { provide: LISTING_MEDIA_STORAGE, useFactory: () => new CloudinaryListingMediaStorage(config) },
        {
          provide: ListingMediaService,
          inject: [DataSource, LISTING_MEDIA_STORAGE],
          useFactory: (source: DataSource, storage: ListingMediaStorage) => new ListingMediaService(source, storage),
        },
        {
          provide: ListingService,
          inject: [DataSource, ListingMediaService],
          useFactory: (source: DataSource, media: ListingMediaService) =>
            new ListingService(source, media, config.AUTH_RATE_LIMIT_SECRET!),
        },
      ],
    };
  }
}
