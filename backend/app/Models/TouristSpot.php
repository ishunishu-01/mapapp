<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TouristSpot extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'name',
        'category',
        'lat',
        'lng',
        'photo_url',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
        ];
    }
}
