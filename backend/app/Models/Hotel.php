<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Hotel extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'owner_id',
        'name',
        'category',
        'city',
        'lat',
        'lng',
        'price_lkr',
        'photo_url',
        'description',
        'amenities',
    ];

    protected function casts(): array
    {
        return [
            'owner_id' => 'integer',
            'lat' => 'float',
            'lng' => 'float',
            'price_lkr' => 'integer',
            'amenities' => 'array',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function packages(): HasMany
    {
        return $this->hasMany(HotelPackage::class, 'hotel_id')->orderByDesc('id');
    }

    public function posts(): HasMany
    {
        return $this->hasMany(HotelPost::class, 'hotel_id')->orderByDesc('id');
    }
}
