FROM php:8.2-apache

RUN apt-get update && apt-get install -y \
    git unzip libsqlite3-dev libpq-dev sqlite3 \
    && docker-php-ext-install pdo pdo_sqlite pdo_pgsql opcache \
    && rm -rf /var/lib/apt/lists/* \
    && a2enmod rewrite

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY . /app

COPY docker/php.ini /usr/local/etc/php/conf.d/sis.ini
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
# Our site file has its own Listen line, so the default port 80 one is removed.
RUN echo "" > /etc/apache2/ports.conf

RUN composer install --no-dev --optimize-autoloader

RUN mkdir -p /var/data storage bootstrap/cache \
    && touch /var/data/database.sqlite \
    && chown -R www-data:www-data /app /var/data

EXPOSE 10000

CMD ["sh", "docker/start.sh"]
