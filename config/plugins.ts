import type { Core } from '@strapi/strapi';

const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv',
];

const deniedTypes = [
  'image/svg+xml',
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => {
  const uploadConfig: Record<string, unknown> = {
    sizeLimit: env.int('UPLOAD_SIZE_LIMIT_MB', 10) * 1024 * 1024,
    security: {
      allowedTypes: allowedMediaTypes,
      deniedTypes,
    },
  };

  // En local, sin CLOUDINARY_NAME, se sigue usando el provider local (./public/uploads).
  // En Render hay que definir las tres variables: el disco del servicio se borra en cada deploy.
  if (env('CLOUDINARY_NAME')) {
    uploadConfig.provider = 'cloudinary';
    uploadConfig.providerOptions = {
      cloud_name: env('CLOUDINARY_NAME'),
      api_key: env('CLOUDINARY_KEY'),
      api_secret: env('CLOUDINARY_SECRET'),
    };
    uploadConfig.actionOptions = {
      upload: { folder: env('CLOUDINARY_FOLDER', 'fer') },
      uploadStream: { folder: env('CLOUDINARY_FOLDER', 'fer') },
      delete: {},
    };
  }

  return {
    'users-permissions': {
      config: {
        jwtManagement: 'refresh',
        sessions: {
          httpOnly: true,
        },
      },
    },
    upload: {
      config: uploadConfig,
    },
  };
};

export default config;
