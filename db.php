<?php
declare(strict_types=1);

/**
 * Simple .env loader (checks current folder first, then parent folder).
 */
function loadEnvFile(): array
{
    $candidates = [
        __DIR__ . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env',
    ];
    $vars = [];
    foreach ($candidates as $file) {
        if (!is_file($file)) {
            continue;
        }
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            $val = trim($val, "\"'");
            if ($key !== '') {
                $vars[$key] = $val;
            }
        }
        break;
    }
    return $vars;
}

/**
 * Database connection helper.
 * Reads credentials from .env and connects to MySQL (`hotel_trvl`),
 * falling back to local SQLite (`travel_data.sqlite`) if MySQL is stopped.
 */
function getDbConnection(): array
{
    $env = loadEnvFile();

    $mysqlHost = $env['DB_HOST'] ?? '127.0.0.1';
    $mysqlPort = (int) ($env['DB_PORT'] ?? 3306);
    $mysqlDb   = $env['DB_NAME'] ?? 'hotel_trvl';
    $mysqlUser = $env['DB_USER'] ?? 'root';
    $mysqlPass = $env['DB_PASS'] ?? '';

    // Safe identifier check for database name
    $safeDb = preg_replace('/[^a-zA-Z0-9_]/', '', $mysqlDb) ?: 'hotel_trvl';

    // 1. Try MySQL first
    try {
        $dsnNoDb = "mysql:host={$mysqlHost};port={$mysqlPort};charset=utf8mb4";
        $opts = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 2,
        ];
        $pdo = new PDO($dsnNoDb, $mysqlUser, $mysqlPass, $opts);
        $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$safeDb}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $pdo->exec("USE `{$safeDb}`");

        initMysqlSchema($pdo);
        seedStarterData($pdo);
        return ['pdo' => $pdo, 'engine' => 'mysql', 'database' => $safeDb];
    } catch (Throwable $e) {
        // Fallback to SQLite if MySQL is stopped
    }

    // 2. SQLite Fallback (zero-config local file)
    $sqlitePath = __DIR__ . DIRECTORY_SEPARATOR . 'travel_data.sqlite';
    $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    initSqliteSchema($pdo);
    seedStarterData($pdo);
    return ['pdo' => $pdo, 'engine' => 'sqlite', 'database' => 'travel_data.sqlite'];
}

function initMysqlSchema(PDO $pdo): void
{
    $pdo->exec("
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `tourist_spots` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `name` VARCHAR(160) NOT NULL,
            `category` VARCHAR(60) NOT NULL DEFAULT 'Attraction',
            `lat` DOUBLE NOT NULL,
            `lng` DOUBLE NOT NULL,
            `photo_url` TEXT,
            `description` TEXT,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    ");
}

function initSqliteSchema(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS hotels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Hotel',
            city TEXT NOT NULL DEFAULT '',
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            price_lkr INTEGER NOT NULL DEFAULT 0,
            photo_url TEXT,
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS tourist_spots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Attraction',
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            photo_url TEXT,
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ");
}

function seedStarterData(PDO $pdo): void
{
    $count = (int) $pdo->query("SELECT COUNT(*) FROM hotels")->fetchColumn();
    if ($count === 0) {
        $hotels = [
            [
                "Earl's Regency Hotel",
                'Luxury Resort',
                'Kandy',
                7.2775,
                80.6656,
                38500,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/SL_Kandy_asv2020-01_img04_Queens_Hotel.jpg/640px-SL_Kandy_asv2020-01_img04_Queens_Hotel.jpg',
                'Scenic hillside resort near the Mahaweli River, ideal base for exploring Temple of the Tooth and Peradeniya Gardens.'
            ],
            [
                'Galle Fort Heritage Hotel',
                'Boutique Hotel',
                'Galle',
                6.0267,
                80.2170,
                42000,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Galle_Fort_Lighthouse_Sri_Lanka.jpg/640px-Galle_Fort_Lighthouse_Sri_Lanka.jpg',
                'Colonial boutique accommodation inside the historic UNESCO Galle Fort walls.'
            ],
            [
                'Sigiriya Village Resort',
                'Eco Resort',
                'Sigiriya',
                7.9510,
                80.7455,
                28500,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Beauty_of_Sigiriya_by_Binuka.jpg/640px-Beauty_of_Sigiriya_by_Binuka.jpg',
                'Cottage-style resort surrounded by greenery with direct views of Sigiriya Lion Rock.'
            ],
            [
                'Cinnamon Grand Colombo',
                'City Hotel',
                'Colombo',
                6.9182,
                79.8486,
                45000,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Colombo_Lotus_Tower_from_Galle_Face.jpg/640px-Colombo_Lotus_Tower_from_Galle_Face.jpg',
                'Five-star city hotel steps away from Galle Face Green, Gangaramaya Temple, and Lotus Tower.'
            ],
            [
                'Mihintale Heritage Inn',
                'Guest House',
                'Mihintale',
                8.3522,
                80.5030,
                12500,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Mihintale_mountain_peak.jpg/640px-Mihintale_mountain_peak.jpg',
                'Peaceful stay close to Mihintale Sacred Mountain and Anuradhapura ancient ruins.'
            ],
        ];

        $stmt = $pdo->prepare(
            "INSERT INTO hotels (name, category, city, lat, lng, price_lkr, photo_url, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        foreach ($hotels as $h) {
            $stmt->execute($h);
        }
    }

    $spotCount = (int) $pdo->query("SELECT COUNT(*) FROM tourist_spots")->fetchColumn();
    if ($spotCount === 0) {
        $spots = [
            [
                'Temple of the Sacred Tooth Relic',
                'Temple',
                7.2936,
                80.6413,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Sri_Dalada_Maligawa_Kandy.jpg/640px-Sri_Dalada_Maligawa_Kandy.jpg',
                'Sacred Buddhist temple in the royal palace complex of Kandy.'
            ],
            [
                'Royal Botanical Gardens, Peradeniya',
                'Garden',
                7.2699,
                80.5955,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Peradeniya_Royal_Botanical_Gardens.jpg/640px-Peradeniya_Royal_Botanical_Gardens.jpg',
                'Famous 147-acre botanical garden known for orchids, royal palms, and giant bamboo.'
            ],
            [
                'Sigiriya Lion Rock Fortress',
                'Heritage',
                7.9570,
                80.7603,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Beauty_of_Sigiriya_by_Binuka.jpg/640px-Beauty_of_Sigiriya_by_Binuka.jpg',
                'Ancient 5th-century rock fortress and UNESCO World Heritage palace ruins.'
            ],
            [
                'Galle Dutch Fort & Lighthouse',
                'Heritage',
                6.0246,
                80.2194,
                'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Galle_Fort_Lighthouse_Sri_Lanka.jpg/640px-Galle_Fort_Lighthouse_Sri_Lanka.jpg',
                '17th-century coastal fortification with ocean views, cafes, and ramparts.'
            ],
        ];

        $stmt = $pdo->prepare(
            "INSERT INTO tourist_spots (name, category, lat, lng, photo_url, description)
             VALUES (?, ?, ?, ?, ?, ?)"
        );
        foreach ($spots as $s) {
            $stmt->execute($s);
        }
    }
}
