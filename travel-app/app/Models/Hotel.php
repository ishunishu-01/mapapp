<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Hotel extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'name',
        'category',
        'city',
        'lat',
        'lng',
        'price_lkr',
        'photo_url',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
            'price_lkr' => 'integer',
        ];
    }
}
