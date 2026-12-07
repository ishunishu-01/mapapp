-- MySQL Schema for Travel Service & Interactive Map
-- Compatible with XAMPP MySQL / MariaDB (phpMyAdmin)

CREATE DATABASE IF NOT EXISTS `hotel_trvl`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `hotel_trvl`;

CREATE TABLE IF NOT EXISTS `hotels` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'Hotel',
  `city` VARCHAR(100) NOT NULL DEFAULT '',
  `lat` DOUBLE NOT NULL,
  `lng` DOUBLE NOT NULL,
  `price_lkr` INT NOT NULL DEFAULT 0,
  `photo_url` TEXT,
  `description` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tourist_spots` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'Attraction',
  `lat` DOUBLE NOT NULL,
  `lng` DOUBLE NOT NULL,
  `photo_url` TEXT,
  `description` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
