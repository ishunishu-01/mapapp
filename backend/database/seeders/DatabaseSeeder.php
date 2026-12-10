<?php

namespace Database\Seeders;

use App\Models\Hotel;
use App\Models\HotelPackage;
use App\Models\HotelPost;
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
                'role' => User::ROLE_ADMIN,
                'is_admin' => true,
                'is_active' => true,
            ]
        );

        $sampleOwner = User::firstOrCreate(
            ['email' => 'owner@travelmap.lk'],
            [
                'name' => 'Kandy Resort Owner',
                'password' => Hash::make('owner123'),
                'role' => User::ROLE_HOTEL_OWNER,
                'phone' => '+94 77 123 4567',
                'is_admin' => false,
                'is_active' => true,
            ]
        );

        User::firstOrCreate(
            ['email' => 'visitor@travelmap.lk'],
            [
                'name' => 'Site Visitor',
                'password' => Hash::make('visitor123'),
                'role' => User::ROLE_USER,
                'phone' => '+94 71 987 6543',
                'is_admin' => false,
                'is_active' => true,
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

        // Assign sample hotel owner to one unassigned hotel if they don't own one yet
        if (!$sampleOwner->hotel()->exists()) {
            $firstUnowned = Hotel::whereNull('owner_id')->orderBy('id')->first();
            if ($firstUnowned) {
                $firstUnowned->update([
                    'owner_id' => $sampleOwner->id,
                    'amenities' => $firstUnowned->amenities ?: ['Free Wi-Fi', 'Swimming Pool', 'Breakfast Included', 'Free Parking'],
                ]);
            }
        }

        $ownerHotel = $sampleOwner->hotel()->first();
        if ($ownerHotel && HotelPackage::where('hotel_id', $ownerHotel->id)->count() === 0) {
            HotelPackage::create([
                'hotel_id' => $ownerHotel->id,
                'title' => 'Cultural Escape Weekend Package',
                'price_lkr' => 45000,
                'duration' => '2 Nights / 3 Days',
                'included_things' => 'Daily Breakfast, Pool & Spa Access, Guided Kandy Temple Shuttle',
                'photo_url' => $ownerHotel->photo_url,
                'description' => 'Relaxing 2-night stay with complimentary breakfast and cultural city tour transport.',
                'is_active' => true,
            ]);
        }

        if ($ownerHotel && HotelPost::where('hotel_id', $ownerHotel->id)->count() === 0 && !empty($ownerHotel->photo_url)) {
            HotelPost::create([
                'hotel_id' => $ownerHotel->id,
                'title' => 'Welcome to ' . $ownerHotel->name,
                'image_url' => $ownerHotel->photo_url,
                'caption' => 'Explore our peaceful rooms, hillside views, and Sri Lankan hospitality.',
                'is_active' => true,
            ]);
        }
    }
}
