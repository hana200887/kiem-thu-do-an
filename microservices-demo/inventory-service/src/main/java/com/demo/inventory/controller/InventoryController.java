package com.demo.inventory.controller;

import com.demo.inventory.dto.ApiResponse;
import com.demo.inventory.dto.CreateProductRequest;
import com.demo.inventory.dto.StockActionRequest;
import com.demo.inventory.entity.Product;
import com.demo.inventory.service.InventoryDomainService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    private final InventoryDomainService inventoryDomainService;

    public InventoryController(InventoryDomainService inventoryDomainService) {
        this.inventoryDomainService = inventoryDomainService;
    }

    @PostMapping("/products")
    public Product createProduct(@Valid @RequestBody CreateProductRequest request) {
        return inventoryDomainService.createProduct(request);
    }

    @GetMapping("/products")
    public List<Product> listProducts() {
        return inventoryDomainService.listProducts();
    }

    @PostMapping("/reserve")
    public ApiResponse reserve(@Valid @RequestBody StockActionRequest request) {
        inventoryDomainService.reserve(request);
        return new ApiResponse(true, "Reserved stock for order " + request.orderId());
    }

    @PostMapping("/release")
    public ApiResponse release(@Valid @RequestBody StockActionRequest request) {
        inventoryDomainService.release(request);
        return new ApiResponse(true, "Released stock for order " + request.orderId());
    }
}
