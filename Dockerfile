# PLK Bolest — build (Astro) + posluživanje (Apache + PHP za prijava.php)

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG SITE_URL=https://plkbolest.hr
ENV SITE_URL=$SITE_URL
RUN npm run build

FROM php:8.3-apache
RUN apt-get update \
 && apt-get install -y --no-install-recommends msmtp ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && a2enmod rewrite headers expires deflate remoteip
COPY docker/vhost.conf /etc/apache2/sites-available/000-default.conf
COPY docker/php.ini /usr/local/etc/php/conf.d/zz-plkbolest.ini
COPY docker/entrypoint.sh /usr/local/bin/plk-entrypoint
RUN chmod +x /usr/local/bin/plk-entrypoint
COPY --from=build /app/dist/ /var/www/html/
EXPOSE 80
ENTRYPOINT ["plk-entrypoint"]
CMD ["apache2-foreground"]
