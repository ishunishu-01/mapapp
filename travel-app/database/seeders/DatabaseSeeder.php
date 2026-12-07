<?php

namespace Database\Seeders;

use App\Models\Hotel;
use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'admin@travelmap.lk'],
            [
                'name' => 'Travel Admin',
                'password' => Hash::make('admin123'),
                'is_admin' => true,
            ]
        );

        if (Hotel::count() === 0) {
            Hotel::insert([
                [
                    'name' => "Earl's Regency Hotel",
                    'category' => 'Luxury Resort',
                    'city' => 'Kandy',
                    'lat' => 7.2775,
                    'lng' => 80.6656,
                    'price_lkr' => 38500,
                    'photo_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/SL_Kandy_asv2020-01_img04_Queens_Hotel.jpg/640px-SL_Kandy_asv2020-01_img04_Queens_Hotel.jpg',
                    'description' => 'Scenic hillside resort near the Mahaweli River, ideal base for exploring Kandy landmarks.',
                ],
                [
                    'name' => 'Galle Fort Heritage Hotel',
                    'category' => 'Boutique Hotel',
                    'city' => 'Galle',
                    'lat' => 6.0267,
                    'lng' => 80.2170,
                    'price_lkr' => 42000,
                    'photo_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Galle_Fort_Lighthouse_Sri_Lanka.jpg/640px-Galle_Fort_Lighthouse_Sri_Lanka.jpg',
                    'description' => 'Colonial boutique stay inside the historic UNESCO Galle Fort walls.',
                ],
                [
                    'name' => 'Sigiriya Village Resort',
                    'category' => 'Eco Resort',
                    'city' => 'Sigiriya',
                    'lat' => 7.9510,
                    'lng' => 80.7455,
                    'price_lkr' => 28500,
                    'photo_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Beauty_of_Sigiriya_by_Binuka.jpg/640px-Beauty_of_Sigiriya_by_Binuka.jpg',
                    'description' => 'Cottage resort surrounded by nature with views of Sigiriya Lion Rock.',
                ],
            ]);
        }

        if (TouristSpot::count() === 0) {
            TouristSpot::insert([
                [
                    'name' => 'Temple of the Sacred Tooth Relic',
                    'category' => 'Temple',
                    'lat' => 7.2936,
                    'lng' => 80.6413,
                    'photo_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Sri_Dalada_Maligawa_Kandy.jpg/640px-Sri_Dalada_Maligawa_Kandy.jpg',
                    'description' => 'Sacred Buddhist temple in the royal palace complex of Kandy.',
                ],
                [
                    'name' => 'Sigiriya Lion Rock Fortress',
                    'category' => 'Heritage',
                    'lat' => 7.9570,
                    'lng' => 80.7603,
                    'photo_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Beauty_of_Sigiriya_by_Binuka.jpg/640px-Beauty_of_Sigiriya_by_Binuka.jpg',
                    'description' => 'Ancient 5th-century rock fortress and UNESCO World Heritage palace ruins.',
                ],
            ]);
        }
    }
}
