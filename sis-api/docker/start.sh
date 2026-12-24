#!/bin/sh
set -e

export PORT="${PORT:-10000}"

php artisan migrate --force
php artisan db:seed --force
php artisan config:cache
php artisan route:cache

# The commands above run as root; Apache runs as www-data and must be able to write here.
chown -R www-data:www-data storage bootstrap/cache database /var/data
chmod -R u+rwX storage bootstrap/cache database /var/data

exec apache2-foreground
